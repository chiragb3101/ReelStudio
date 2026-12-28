import { describe, expect, it } from "vitest";
import { SAID } from "@/core/hooks";
import { OPENING, STALE } from "./craft";
import { OPENINGS } from "./openings";

describe("real openings", () => {
  it("are known by what they do, and say where they come from", () => {
    const ways = SAID.map((s) => s.id);
    for (const o of OPENINGS) {
      expect(ways).toContain(o.way);
      expect(o.url).toMatch(/^https:\/\//);
      expect(o.proof).not.toBe("");
    }
    expect(new Set(OPENINGS.map((o) => o.line)).size).toBe(OPENINGS.length);
  });
  it("teach nothing the editor would strike out again", () => {
    for (const o of OPENINGS) expect(STALE.filter((phrase) => o.line.toLowerCase().includes(phrase))).toEqual([]);
  });
  it("reach the writer without their numbers, which would be taken for facts", () => {
    expect(OPENING).toContain(OPENINGS[0].line);
    for (const o of OPENINGS) expect(OPENING).not.toContain(o.proof);
  });
});
