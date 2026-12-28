import { MOST_STILL } from "./ai-contract";
import { findPhotos } from "./commons";
import { isolate, MAX_CUT } from "./isolate";
import { newId } from "./project";
import { MOST_PHOTOS, type Art, type Clip, type PhotoWish } from "./types";

/** A photograph a scene may use, under the name its code knows it by. */
export interface Found {
  name: string;
  what: string;
  cut: boolean;
  clip: Clip;
  credit?: string;
  person?: boolean;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  return { canvas, ctx };
}

/** One photograph, freed from its background when that is asked for and possible. */
async function prepare(photo: Blob, cut: boolean, name: string, projectId: string): Promise<{ clip: Clip; cut: boolean } | null> {
  const image = await createImageBitmap(photo).catch(() => null);
  if (!image) return null;
  const scale = Math.min(1, MAX_CUT / Math.max(image.width, image.height));
  const { canvas, ctx } = canvasOf(image.width * scale, image.height * scale);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const keep = (blob: Blob, width: number, height: number): Clip => ({
    id: newId(), kind: "picture", projectId, blob, name, duration: 0, width, height, hasAudio: false, poster: blob,
  });
  if (cut) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const box = isolate(pixels.data, canvas.width, canvas.height);
    if (box) {
      const free = canvasOf(box.w, box.h);
      free.ctx.putImageData(pixels, -box.x, -box.y);
      const blob = await toBlob(free.canvas, "image/webp", 0.9);
      if (blob) return { clip: keep(blob, box.w, box.h), cut: true };
    }
  }
  const blob = await toBlob(canvas, "image/jpeg", 0.88);
  return blob && { clip: keep(blob, canvas.width, canvas.height), cut: false };
}

/** Photographs for these wishes. Fewer, or none, when they are not to be had: a scene works without. */
export async function gather(wishes: readonly PhotoWish[], projectId: string, signal: AbortSignal): Promise<Found[]> {
  const found: Found[] = [];
  // Several of one thing are tried, so that there is a good one among them.
  const each = Math.min(3, Math.floor(MOST_PHOTOS / Math.max(1, wishes.length)));
  for (const { find, cut, person } of wishes.slice(0, MOST_PHOTOS)) {
    // More are looked at than kept: with a plain background they are worth more than without.
    const photos = await findPhotos(find, cut ? each + 2 : each, person);
    signal.throwIfAborted();
    const ready = (await Promise.all(photos.map(({ blob, credit }) => prepare(blob, cut, find, projectId).then((p) => p && { ...p, ...(credit ? { credit } : {}) }).catch(() => null)))).filter((p) => p !== null);
    ready.sort((a, b) => Number(b.cut) - Number(a.cut));
    for (const p of ready.slice(0, each)) found.push({ name: `photo${found.length + 1}`, what: find.slice(0, 80), ...p, ...(person ? { person } : {}) });
  }
  signal.throwIfAborted();
  return found;
}

/** The best quality of this picture that may still be sent. */
export function sendable(at: (quality: number) => string): string | undefined {
  for (const quality of [0.75, 0.6, 0.45, 0.3]) {
    const url = at(quality);
    if (url.length <= MOST_STILL) return url;
  }
  return undefined;
}

/** All of them on one page with their names, for the model to choose from. */
export async function sheetOf(found: readonly Found[]): Promise<string | undefined> {
  if (!found.length) return undefined;
  const SIDE = 300;
  const LABEL = 34;
  const { canvas, ctx } = canvasOf(SIDE * Math.min(3, found.length), (SIDE + LABEL) * Math.ceil(found.length / 3));
  ctx.fillStyle = "#E9A93A";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "bold 24px sans-serif";
  for (const [i, { clip, name }] of found.entries()) {
    const x = (i % 3) * SIDE;
    const y = Math.floor(i / 3) * (SIDE + LABEL);
    const image = await createImageBitmap(clip.blob);
    const scale = Math.min((SIDE - 12) / image.width, (SIDE - 12) / image.height);
    ctx.drawImage(image, x + (SIDE - image.width * scale) / 2, y + LABEL + (SIDE - image.height * scale) / 2, image.width * scale, image.height * scale);
    image.close();
    ctx.fillStyle = "#000";
    ctx.fillRect(x, y, SIDE, LABEL);
    ctx.fillStyle = "#fff";
    ctx.fillText(name, x + 8, y + 25);
  }
  return sendable((quality) => canvas.toDataURL("image/jpeg", quality));
}

/** Only what the code shows is kept with the reel. */
export function shownIn(code: string, found: readonly Found[]): Found[] {
  // Names that are put together while it runs cannot be read off the code.
  if (/photo(["'`]\s*\+|\$\{)/.test(code)) return [...found];
  return found.filter(({ name }) => new RegExp(`\\b${name}\\b`).test(code));
}

export const asArt = (found: readonly Found[]): Pick<Art, "photos"> => (found.length ? { photos: found.map(({ name, clip, what, credit, person }) => ({ name, clipId: clip.id, what, ...(credit ? { credit } : {}), ...(person ? { person } : {}) })) } : {});
