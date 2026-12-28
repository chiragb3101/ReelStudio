import { describe, expect, it } from "vitest";
import { figureIn, hintFor } from "./framing";

const W = 90;
const H = 160;
/** A head and shoulders, in pixels of a 90 by 160 frame. */
function somebody(x: number, top: number, head: number, w = W) {
  const sure = new Float32Array(w * H);
  for (let y = 0; y < H; y++)
    for (let i = 0; i < w; i++) {
      const inHead = y >= top && y < top + head * 1.3 && Math.abs(i - x) <= head / 2;
      const inBody = y >= top + head * 1.3 && Math.abs(i - x) <= head * 1.1;
      if (inHead || inBody) sure[y * w + i] = 0.95;
    }
  return sure;
}
const see = (x: number, top: number, head: number, layout?: Parameters<typeof hintFor>[3]) => hintFor(figureIn(somebody(x, top, head), W, H), 0.5, "close", layout).text;

describe("framing", () => {
  it("measures somebody in the part of a wide camera that is seen", () => {
    const wide = figureIn(somebody(142, 20, 36, 284), 284, H);
    expect(wide?.middle).toBeCloseTo(0.5, 1);
    expect(wide?.top).toBeCloseTo(20 / 160, 2);
    expect(figureIn(new Float32Array(W * H), W, H)).toBeNull();
  });
  it("says one thing at a time, the worst first", () => {
    expect(see(45, 20, 38)).toBe("Good. Stay there.");
    expect(see(45, 0, 38)).toBe("Your head is cut off. Tilt the phone up.");
    expect(see(45, 90, 38)).toBe("Too much space above you. Tilt the phone down.");
    expect(see(20, 20, 30)).toBe("Move to the middle.");
    expect(see(45, 20, 12)).toBe("Come closer.");
    expect(see(45, 20, 70)).toBe("Step back a little.");
    expect(hintFor(null, 0.5, "close", "full").text).toBe("Step into the outline.");
    expect(hintFor(null, 0.05, "close", "full").text).toMatch(/Too dark/);
  });
  it("knows how much of the take a layout shows", () => {
    // Fine when the whole frame is used, cut off when only the middle is.
    expect(see(45, 14, 38, "full")).toBe("Good. Stay there.");
    expect(see(45, 14, 38, "below")).toMatch(/cut off/);
    expect(see(45, 14, 38, "over")).toBe("Leave some space above your head.");
  });
});
