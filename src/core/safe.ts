import { FRAME_H, type Layout } from "./types";

/** Clear of Instagram's own buttons and text, of the captions, and of the person. */
export function safeArea(layout: Layout | "scene", captions: boolean): { x: number; y: number; w: number; h: number } {
  if (layout === "below") return { x: 60, y: 200, w: 960, h: 480 };
  if (layout === "above") return { x: 60, y: 200, w: 960, h: 560 };
  if (layout === "behind") return { x: 60, y: 210, w: 960, h: 450 };
  if (layout === "corner") return { x: 60, y: 210, w: 960, h: 650 };
  return { x: 60, y: 210, w: 960, h: captions ? 960 : 1240 };
}

/** The strip of a scene, in its own coordinates, that captions lie on. */
export function captionBand(layout: Layout | "scene", captionY: number): { y: number; h: number } {
  if (layout === "below") return { y: 0, h: 190 };
  if (layout === "above") return { y: 770, h: 190 };
  const middle = (CAPTIONS_AT[layout] ?? captionY) * FRAME_H;
  return { y: Math.round(middle - 130), h: 260 };
}

/** Where captions go when a scene shares the frame; elsewhere the person chooses. */
export const CAPTIONS_AT: Partial<Record<Layout | "scene", number>> = { below: 0.5, above: 0.5, behind: 0.8, corner: 0.5 };
