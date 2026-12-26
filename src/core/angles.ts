import type { Angle } from "./types";

/** Camera angles someone can film alone with a phone. `ui/angle.tsx` draws the framing guide. */
export const ANGLE_INFO: Record<Angle, { name: string; how: string; rear?: boolean }> = {
  close: { name: "Close-up", how: "Arm’s length, eyes on the upper line." },
  waist: { name: "Waist up", how: "Prop the phone at eye level, one step back." },
  full: { name: "Full body", how: "Prop the phone and step back until your feet show." },
  side: { name: "From the side", how: "Phone at your side. Look ahead, not at the lens." },
  shoulder: { name: "Over the shoulder", how: "Phone behind you, showing what you see.", rear: true },
  above: { name: "From above", how: "Point the phone straight down at your hands.", rear: true },
  detail: { name: "Detail", how: "Move in until one thing fills the frame.", rear: true },
  walk: { name: "Walking", how: "Arm’s length, walk slowly, keep your head in the frame." },
};
