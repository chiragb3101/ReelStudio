import { paginate, wordsWithin, type CaptionPage } from "./captions";
import type { Segment } from "./timeline";
import { FPS, FRAME_H, FRAME_W, type CoverLayout, type Style } from "./types";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Picture {
  image: CanvasImageSource;
  width: number;
  height: number;
}

const INK = "#121719";
const DISPLAY = `"Barlow Condensed", "Arial Narrow", "Noto Sans", sans-serif`;
const display = (px: number) => `700 ${Math.round(px)}px ${DISPLAY}`;

/** Canvas silently substitutes a font that has not loaded, so wait for it. */
export async function loadFonts(): Promise<void> {
  await Promise.all([
    document.fonts.load(display(100), "Aa"),
    document.fonts.load(display(100), "Łő"),
  ]).catch(() => undefined);
}

/** Where a picture lands in the frame. */
export function place(
  width: number,
  height: number,
  framing: "fill" | "fit",
  focus: number,
  zoom: number,
): { x: number; y: number; w: number; h: number } {
  const fit = framing === "fill" ? Math.max : Math.min;
  const scale = fit(FRAME_W / width, FRAME_H / height) * zoom;
  const w = width * scale;
  const h = height * scale;
  const along = (free: number, f: number) => free * f;
  const x = w > FRAME_W && width / height > FRAME_W / FRAME_H ? along(FRAME_W - w, focus) : (FRAME_W - w) / 2;
  const y = h > FRAME_H && width / height < FRAME_W / FRAME_H ? along(FRAME_H - h, focus) : (FRAME_H - h) / 2;
  return { x, y, w, h };
}

let tiny: HTMLCanvasElement | null = null;

function drawPicture(ctx: Ctx, pic: Picture, framing: "fill" | "fit", focus: number, zoom: number) {
  const box = place(pic.width, pic.height, framing, focus, zoom);
  const covers = box.w >= FRAME_W - 1 && box.h >= FRAME_H - 1;
  if (!covers) {
    // Blur by shrinking and enlarging: ctx.filter does not exist in every Safari.
    tiny ??= document.createElement("canvas");
    tiny.width = 18;
    tiny.height = 32;
    const small = tiny.getContext("2d");
    if (small) {
      const k = Math.max(18 / pic.width, 32 / pic.height);
      const w = pic.width * k;
      const h = pic.height * k;
      small.drawImage(pic.image, (18 - w) / 2, (32 - h) / 2, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(tiny, 0, 0, FRAME_W, FRAME_H);
      ctx.fillStyle = "rgba(16,19,21,0.55)";
      ctx.fillRect(0, 0, FRAME_W, FRAME_H);
    }
  }
  ctx.drawImage(pic.image, box.x, box.y, box.w, box.h);
}

function wrap(ctx: Ctx, words: readonly string[], maxWidth: number): string[][] {
  const lines: string[][] = [];
  let line: string[] = [];
  for (const word of words) {
    if (line.length && ctx.measureText([...line, word].join(" ")).width > maxWidth) {
      lines.push(line);
      line = [];
    }
    line.push(word);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** Largest size at which the text fits the box, wrapped. */
function fitText(ctx: Ctx, text: string, maxWidth: number, maxHeight: number, from: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let size = from;
  for (;;) {
    ctx.font = display(size);
    const lines = wrap(ctx, words, maxWidth);
    const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l.join(" ")).width));
    if ((widest <= maxWidth && lines.length * size <= maxHeight) || size <= 40) {
      return { size, lines: lines.map((l) => l.join(" ")) };
    }
    size -= 6;
  }
}

function pill(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function drawCaptions(ctx: Ctx, page: CaptionPage, time: number, style: Style) {
  const texts = page.words.map((w) => w.text.toLocaleUpperCase());
  let size = 104 * style.captionScale;
  ctx.font = display(size);
  const widest = Math.max(...texts.map((t) => ctx.measureText(t).width));
  if (widest > 900) {
    size *= 900 / widest;
    ctx.font = display(size);
  }
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";

  const gap = ctx.measureText(" ").width + size * 0.06;
  const rows: { index: number; text: string; width: number }[][] = [[]];
  let used = 0;
  texts.forEach((text, index) => {
    const width = ctx.measureText(text).width;
    if (used > 0 && used + gap + width > 900) {
      rows.push([]);
      used = 0;
    }
    used += (used > 0 ? gap : 0) + width;
    rows[rows.length - 1].push({ index, text, width });
  });

  let current = 0;
  page.words.forEach((w, i) => {
    if (time >= w.start) current = i;
  });

  const lineHeight = size * 1.16;
  const height = rows.length * lineHeight;
  const middle = Math.min(
    FRAME_H - 240 - height / 2,
    Math.max(200 + height / 2, style.captionY * FRAME_H),
  );
  const widths = rows.map((r) => r.reduce((n, w) => n + w.width, 0) + gap * (r.length - 1));

  if (style.look === "block") {
    ctx.fillStyle = "rgba(18,23,25,0.92)";
    rows.forEach((_, r) => {
      const top = middle - height / 2 + r * lineHeight;
      pill(ctx, (FRAME_W - widths[r]) / 2 - size * 0.34, top, widths[r] + size * 0.68, lineHeight + 1, size * 0.34);
    });
  }

  rows.forEach((row, r) => {
    let x = (FRAME_W - widths[r]) / 2;
    const baseline = middle - height / 2 + r * lineHeight + size * 0.92;
    for (const word of row) {
      const active = word.index === current;
      if (style.look === "marker" && active) {
        ctx.fillStyle = style.accent;
        pill(ctx, x - size * 0.16, baseline - size * 0.84, word.width + size * 0.32, size * 1.02, size * 0.26);
        ctx.fillStyle = INK;
        ctx.fillText(word.text, x, baseline);
      } else {
        if (style.look !== "block") {
          ctx.strokeStyle = "rgba(18,23,25,0.9)";
          ctx.lineWidth = size * 0.13;
          ctx.strokeText(word.text, x, baseline);
        }
        ctx.fillStyle = style.look === "block" && active ? style.accent : "#FFFFFF";
        ctx.fillText(word.text, x, baseline);
      }
      x += word.width + gap;
    }
  });
}

function drawCard(ctx: Ctx, line: string, accent: string) {
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  const { size, lines } = fitText(ctx, line, 860, 1200, 190);
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const top = (FRAME_H - lines.length * size) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 110, top + i * size + size * 0.8));
}

const pageCache = new WeakMap<object, { key: string; pages: CaptionPage[] }>();

function pagesFor(segment: Segment): CaptionPage[] {
  const captions = segment.shot.captions;
  if (!captions) return [];
  const key = `${segment.sourceStart}:${segment.frames}`;
  const known = pageCache.get(captions);
  if (known?.key === key) return known.pages;
  const end = segment.sourceStart + segment.frames / FPS;
  const pages = paginate(wordsWithin(captions.words, segment.sourceStart, end));
  pageCache.set(captions, { key, pages });
  return pages;
}

/** Paint one reel frame. Preview and export both go through here, so they cannot differ. */
export function drawFrame(
  ctx: Ctx,
  segment: Segment,
  frameInSegment: number,
  picture: Picture | null,
  style: Style,
): void {
  if (segment.kind === "card") {
    drawCard(ctx, segment.shot.line, style.accent);
    return;
  }
  ctx.fillStyle = "#101315";
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  const { framing, focus } = segment.shot;
  if (picture) {
    // Tightening every other shot hides the jump between takes from one position.
    const zoom = style.punchIn && framing === "fill" && segment.index % 2 === 1 ? 1.1 : 1;
    drawPicture(ctx, picture, framing, focus, zoom);
  }
  if (style.captionsOn) {
    const time = segment.sourceStart + frameInSegment / FPS;
    const page = pagesFor(segment).find((p) => time >= p.start && time < p.end);
    if (page) drawCaptions(ctx, page, time, style);
  }
}

export function drawCover(
  ctx: Ctx,
  picture: Picture | null,
  cover: { title: string; layout: CoverLayout },
  shot: { framing: "fill" | "fit"; focus: number },
  accent: string,
): void {
  const title = cover.title.trim();
  if (!picture) {
    drawCard(ctx, title || " ", accent);
    return;
  }
  ctx.fillStyle = "#101315";
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  drawPicture(ctx, picture, shot.framing, shot.focus, 1);
  if (!title) return;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // The profile grid crops the cover to its middle 3:4, y 240 to 1680. Titles stay inside it.
  if (cover.layout === "split") {
    const { size, lines } = fitText(ctx, title, 880, 460, 170);
    const height = Math.max(420, lines.length * size + 120);
    const top = 1680 - height;
    ctx.fillStyle = accent;
    pill(ctx, 0, top, FRAME_W, FRAME_H - top + 120, 90);
    ctx.fillStyle = INK;
    lines.forEach((l, i) => ctx.fillText(l, 90, top + 50 + i * size + size * 0.8));
    return;
  }
  const { size, lines } = fitText(ctx, title, 840, 640, 180);
  const lineHeight = size * 1.06;
  const height = lines.length * lineHeight;
  const top = cover.layout === "top" ? 330 : 1590 - height;
  lines.forEach((l, i) => {
    const y = top + i * lineHeight;
    ctx.fillStyle = accent;
    pill(ctx, 74, y, ctx.measureText(l).width + 72, lineHeight + 1, size * 0.24);
  });
  ctx.fillStyle = INK;
  lines.forEach((l, i) => ctx.fillText(l, 110, top + i * lineHeight + size * 0.88));
}
