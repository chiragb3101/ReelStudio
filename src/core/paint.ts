import { LETTERS } from "./fonts";
import type { Lettering } from "./types";

/** Lettering and shapes shared by everything drawn into a reel. */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const INK = "#121719";
export { loadFonts } from "./fonts";

let lettering: Lettering = "condensed";
/** The face everything after this is lettered in. Set once at the start of each frame. */
export const setLettering = (l: Lettering | undefined) => {
  lettering = l ?? "condensed";
};
export const display = (px: number) => `${LETTERS[lettering].weight} ${Math.round(px)}px ${LETTERS[lettering].css}`;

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
export function fitText(ctx: Ctx, text: string, maxWidth: number, maxHeight: number, from: number, leading = 1) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let size = from;
  for (;;) {
    ctx.font = display(size);
    const lines = wrap(ctx, words, maxWidth);
    const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l.join(" ")).width));
    if ((widest <= maxWidth && lines.length * size * leading <= maxHeight) || size <= 40) {
      return { size, lines: lines.map((l) => l.join(" ")) };
    }
    size -= 6;
  }
}

/** How far a marker reaches above the baseline, and its height. Devanagari carries vowel signs above the line and below it. */
export function markerSpan(ctx: Ctx, text: string, size: number): { up: number; tall: number } {
  const m = ctx.measureText(text);
  const hindi = /\p{Script=Devanagari}/u.test(text);
  const up = hindi ? Math.max(0.84 * size, m.actualBoundingBoxAscent + 0.09 * size) : 0.84 * size;
  const down = hindi ? Math.max(0.18 * size, m.actualBoundingBoxDescent + 0.09 * size) : 0.18 * size;
  return { up, tall: up + down };
}

export function pill(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number) {
  if (w <= 0 || h <= 0) return;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
  ctx.fill();
}
