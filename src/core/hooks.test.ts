import { describe, expect, it } from "vitest";
import { drawnAs, firstPictures, openingOf, SEEN, SEEN_IDS } from "./hooks";
import { cuesOf } from "./sound";
import { newProject, newShot } from "./project";
import { buildTimeline } from "./timeline";
import type { SoundKind } from "./types";

describe("first pictures", () => {
  it("are offered only where they can be made", () => {
    const filmed = firstPictures({ film: true, draw: false });
    expect(filmed).not.toContain("Drawn:");
    // Lettering cannot be filmed.
    expect(filmed).not.toContain("- words:");
    expect(firstPictures({ film: false, draw: true })).not.toContain("Filmed:");
  });
  it("each have a name of their own and say how they are drawn", () => {
    expect(new Set(SEEN_IDS).size).toBe(SEEN.length);
    for (const id of SEEN_IDS) expect(drawnAs(id)).not.toBe("");
  });
});

describe("the opening of a reel", () => {
  const opening = (line: string, sound: SoundKind | "" = "") => ({ line, seen: "result" as const, see: "The finished week", sound });
  it("belongs to the line it was picked with", () => {
    expect(openingOf({ line: " One. ", opening: opening("One.") })?.see).toBe("The finished week");
    expect(openingOf({ line: "Two.", opening: opening("One.") })).toBeNull();
    expect(openingOf({ line: "One." })).toBeNull();
  });
  it("is heard on the first frame, once", () => {
    const shots = ["One.", "Two."].map((line) => ({ ...newShot(line), card: true, opening: opening(line, "door") }));
    const cues = (list: typeof shots) => cuesOf(buildTimeline({ ...newProject(), shots: list }, new Map())).filter((c) => c.kind === "door");
    expect(cues(shots)).toEqual([{ at: 0, kind: "door", gain: 0.5 }]);
    expect(cues([{ ...shots[0], line: "Changed." }])).toEqual([]);
  });
});
