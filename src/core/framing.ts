import type { Angle, Layout } from "./types";

/** The part of a take that is seen in the reel, top and bottom, as fractions of its height. */
export interface Zone {
  top: number;
  bottom: number;
  /** Where a head should not go, for lettering above it. */
  clear: number;
}

/** Follows how `drawTogether` in draw.ts crops a take. */
export function zoneOf(layout: Layout | undefined): Zone {
  switch (layout) {
    case "below":
    case "above":
      return { top: 0.15, bottom: 0.65, clear: 0.17 };
    case "corner":
      return { top: 0.11, bottom: 0.74, clear: 0.14 };
    case "behind":
      return { top: 0, bottom: 0.76, clear: 0.06 };
    case "over":
      return { top: 0, bottom: 1, clear: 0.17 };
    default:
      return { top: 0, bottom: 1, clear: 0.04 };
  }
}

/** Somebody in a picture: fractions of the visible 9:16 frame. */
export interface Figure {
  /** The top of the head, the middle of it from the left, and how wide it is. */
  top: number;
  middle: number;
  headWidth: number;
  /** How much of the frame they fill. */
  area: number;
}

/** How wide a head is in the frame when it is framed as asked. */
const HEAD: Partial<Record<Angle, number>> = { close: 0.44, waist: 0.3, full: 0.17, walk: 0.38 };

/** Reads a figure out of how sure the model is that each pixel is somebody. */
export function figureIn(sure: ArrayLike<number>, w: number, h: number): Figure | null {
  // A camera may be wider than the reel; only the middle is seen.
  const seen = Math.min(w, Math.round((h * 9) / 16));
  const left = Math.floor((w - seen) / 2);
  const rows: { from: number; to: number; n: number }[] = [];
  let area = 0;
  for (let y = 0; y < h; y++) {
    let n = 0;
    let from = seen;
    let to = -1;
    for (let x = 0; x < seen; x++) {
      if (sure[y * w + left + x] < 0.6) continue;
      n++;
      from = Math.min(from, x);
      to = x;
    }
    area += n;
    rows.push({ from, to, n });
  }
  if (area < seen * h * 0.02) return null;
  // Specks above the head are not hair.
  const top = rows.findIndex((r, y) => r.n > seen * 0.04 && (rows[y + 2]?.n ?? 0) > seen * 0.04);
  if (top < 0) return null;
  const head = rows.slice(top, top + Math.max(2, Math.round(h * 0.1))).filter((r) => r.n);
  const widest = head.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  return { top: top / h, middle: (widest.from + widest.to) / 2 / seen, headWidth: (widest.to - widest.from) / seen, area: area / (seen * h) };
}

export interface Hint {
  ok: boolean;
  text: string;
}

/** The one thing to change before recording, or that it is right. */
export function hintFor(figure: Figure | null, light: number, angle: Angle | undefined, layout: Layout | undefined): Hint {
  if (light < 0.14) return { ok: false, text: "Too dark. Face a window or a lamp." };
  if (!figure) return { ok: false, text: "Step into the outline." };
  const zone = zoneOf(layout);
  const tall = zone.bottom - zone.top;
  const head = HEAD[angle ?? "close"];
  if (head && figure.headWidth > head * 1.55) return { ok: false, text: "Step back a little." };
  if (figure.top < zone.top + 0.005) return { ok: false, text: "Your head is cut off. Tilt the phone up." };
  if (figure.top < zone.clear) return { ok: false, text: "Leave some space above your head." };
  if (head && figure.headWidth < head * 0.45) return { ok: false, text: "Come closer." };
  if (figure.top > zone.top + tall * 0.42) return { ok: false, text: "Too much space above you. Tilt the phone down." };
  if (angle !== "side" && Math.abs(figure.middle - 0.5) > 0.16) return { ok: false, text: "Move to the middle." };
  return { ok: true, text: "Good. Stay there." };
}
