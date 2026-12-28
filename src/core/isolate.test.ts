import { describe, expect, it } from "vitest";
import { isolate } from "./isolate";

const SIDE = 40;
function photo(at: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let i = 0; i < SIDE * SIDE; i++) data.set([...Array<number>(3).fill(at(i % SIDE, Math.floor(i / SIDE))), 255], i * 4);
  return data;
}
const inside = (x: number, y: number) => x >= 10 && x < 30 && y >= 5 && y < 35;

describe("isolate", () => {
  it("frees a thing from a plain ground and keeps what is inside it", () => {
    // The bright spot in the middle has the colour of the ground, but is no part of it.
    const data = photo((x, y) => (x === 20 && y === 20 ? 240 : inside(x, y) ? 40 : 240));
    expect(isolate(data, SIDE, SIDE)).toEqual({ x: 10, y: 5, w: 20, h: 30 });
    expect(data[3]).toBe(0);
    expect(data[(20 * SIDE + 20) * 4 + 3]).toBe(255);
  });
  it("leaves a picture of a place whole", () => {
    const data = photo((x, y) => (x * 37 + y * 91) % 255);
    expect(isolate(data, SIDE, SIDE)).toBeNull();
    expect(data[3]).toBe(255);
  });
  it("gives up when nothing would be left", () => {
    expect(isolate(photo(() => 200), SIDE, SIDE)).toBeNull();
  });
});
