import type { Look } from "./types";

type Colours = Pick<Look, "bg" | "alt" | "ink" | "pop">;
export const DEFAULT_LOOK: Look = { motif: "", bg: "#12151C", alt: "#2B3350", ink: "#FFFFFF", pop: "#FF5A5F" };

const HEX = /^#[0-9a-f]{6}$/i;
function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [brightness(a), brightness(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** Light enough to need dark lettering on it. */
export const isLight = (hex: string) => contrast(hex, "#121719") > contrast(hex, "#FFFFFF");

/** Colours a model picked, made safe to use: real colours, with lettering that can be read on both grounds. */
export function tidyColours(look: Colours): Colours {
  const real = (c: string, or: string) => (HEX.test(c.trim()) ? c.trim().toUpperCase() : or);
  const bg = real(look.bg, DEFAULT_LOOK.bg);
  let alt = real(look.alt, DEFAULT_LOOK.alt);
  let ink = real(look.ink, DEFAULT_LOOK.ink);
  if (contrast(ink, bg) < 4.5) ink = isLight(bg) ? "#121719" : "#FFFFFF";
  if (contrast(ink, alt) < 3) alt = bg;
  return { bg, alt, ink, pop: real(look.pop, DEFAULT_LOOK.pop) };
}
