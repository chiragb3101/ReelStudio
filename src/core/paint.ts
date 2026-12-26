/** Lettering and shapes shared by everything drawn into a reel. */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const INK = "#121719";
const DISPLAY = `"Barlow Condensed", "Arial Narrow", "Noto Sans", sans-serif`;
export const display = (px: number) => `700 ${Math.round(px)}px ${DISPLAY}`;

/** Canvas silently substitutes a font that has not loaded, so wait for it. */
export async function loadFonts(): Promise<void> {
  await Promise.all([
    document.fonts.load(display(100), "Aa"),
    document.fonts.load(display(100), "Łő"),
  ]).catch(() => undefined);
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

export function pill(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number) {
  if (w <= 0 || h <= 0) return;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
  ctx.fill();
}
