import { actFor } from "./art";
import { openCutter } from "./cutout";
import { drawFrame } from "./draw";
import { grabFrame, openPicture } from "./media";
import { loadFonts } from "./paint";
import { isSticker } from "./setup";
import type { Segment } from "./timeline";
import { FPS, FRAME_W, type Clip, type Project } from "./types";

/** One frame of the reel as it will be exported, drawn onto a canvas of any width. */
export async function drawStill(canvas: HTMLCanvasElement, segment: Segment, frame: number, project: Project, clips: ReadonlyMap<string, Clip>): Promise<void> {
  const { shot, layout, kind } = segment;
  const scale = canvas.width / FRAME_W;
  const clip = kind === "clip" && shot.clipId ? clips.get(shot.clipId) : undefined;
  const still = kind === "scene" && shot.picture ? clips.get(shot.picture) : undefined;
  const at = Math.min(segment.sourceStart + frame / FPS, segment.sourceEnd - 0.5 / FPS);
  const [taken, held, image, cutter] = await Promise.all([
    clip ? grabFrame(clip.blob, at, 540).catch(() => null) : null,
    still ? openPicture(still) : null,
    actFor(segment, project, clips)?.frame(frame, scale) ?? null,
    layout === "behind" ? openCutter() : null,
    loadFonts(),
  ]);
  const take = taken ? { image: taken, width: taken.width, height: taken.height } : held;
  const cut = !!(image && cutter && take);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrame(ctx, segment, frame, cut && take && cutter ? cutter.cut(take, isSticker(project)) : take, project.style, { image, cut });
  }
  image?.close();
}

const CELL_W = 170;
const CELL_H = 302;
const SHOTS_A_SHEET = 4;

/** The whole cut on a few sheets, three frames for each shot, each marked with its number. */
export async function contactSheets(segments: readonly Segment[], project: Project, clips: ReadonlyMap<string, Clip>, signal: AbortSignal): Promise<string[]> {
  const sheets: string[] = [];
  const cell = document.createElement("canvas");
  cell.width = CELL_W;
  cell.height = CELL_H;
  for (let from = 0; from < segments.length; from += SHOTS_A_SHEET) {
    const shown = segments.slice(from, from + SHOTS_A_SHEET);
    const sheet = document.createElement("canvas");
    sheet.width = CELL_W * 6;
    sheet.height = (CELL_H + 26) * Math.ceil(shown.length / 2);
    const ctx = sheet.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    for (const [i, segment] of shown.entries()) {
      const x = (i % 2) * CELL_W * 3;
      const y = Math.floor(i / 2) * (CELL_H + 26);
      ctx.fillStyle = "#000000";
      ctx.font = "700 20px sans-serif";
      ctx.fillText(`SHOT ${segment.index + 1}`, x + 6, y + 20);
      for (const [k, along] of [0.04, 0.5, 0.92].entries()) {
        signal.throwIfAborted();
        await drawStill(cell, segment, Math.min(segment.frames - 1 - (segment.leaves === "whip" ? 8 : 0), Math.max(segment.index > 0 && segment.shot.transition === "whip" ? 8 : 0, Math.floor(segment.frames * along))), project, clips);
        ctx.drawImage(cell, x + k * CELL_W, y + 26, CELL_W - 3, CELL_H);
      }
    }
    sheets.push(sheet.toDataURL("image/jpeg", 0.66));
  }
  return sheets;
}

/** A few pictures of one take, small, for a second opinion. */
export async function takeStills(clip: Clip, start: number, end: number): Promise<{ frames: string[]; light: number }> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const frames: string[] = [];
  let light = 0;
  for (const along of [0.03, 0.35, 0.65, 0.95]) {
    const found = await grabFrame(clip.blob, start + (end - start) * along, 360).catch(() => null);
    if (!found || !ctx) continue;
    canvas.width = found.width;
    canvas.height = found.height;
    ctx.drawImage(found, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 0; i < data.length; i += 64) sum += 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
    light += sum / (data.length / 64) / 255 / 4;
    frames.push(canvas.toDataURL("image/jpeg", 0.7));
  }
  return { frames, light };
}
