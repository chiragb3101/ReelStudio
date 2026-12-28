import { describe, expect, it } from "vitest";
import { newProject, newShot } from "@/core/project";
import type { Project, Shot } from "@/core/types";
import { changed } from "./direct";

const shot = (line: string, more: Partial<Shot> = {}): Shot => ({ ...newShot(line), planned: line, role: "camera", ...more });
const reel = (...shots: Shot[]): Project => ({ ...newProject(), shots });
const after = (p: Project, change: Parameters<typeof changed>[1]["change"], value: string, at = 0) => changed(p, { change, value }, p.shots[at]?.id);

describe("changed", () => {
  const p = reel(shot("One."), shot("Two.", { clipId: "take" }), shot("Three.", { role: "graphic" }));
  it("rewrites a line without asking for approval again, and leaves the take", () => {
    expect(after(p, "line", " Two, better. ", 1)?.shots?.[1]).toMatchObject({ line: "Two, better.", planned: "Two, better.", clipId: "take" });
    expect(after(p, "line", "  ")).toBeNull();
  });
  it("moves and deletes only what is there", () => {
    expect(after(p, "move", "1", 2)?.shots?.map((s) => s.line)).toEqual(["Three.", "One.", "Two."]);
    expect(after(p, "move", "9")).toBeNull();
    expect(after(p, "move", "soon")).toBeNull();
    expect(after(p, "delete", "", 1)?.shots).toHaveLength(2);
    expect(changed(p, { change: "delete", value: "" }, undefined)).toBeNull();
    expect(after(reel(shot("Only.")), "delete", "")).toBeNull();
  });
  it("takes only layouts there are, and only where somebody is filmed", () => {
    expect(after(p, "layout", "behind", 1)?.shots?.[1]).toMatchObject({ layout: "behind", visual: expect.stringContaining("line") });
    expect(after(p, "layout", "upside down", 1)).toBeNull();
    expect(after(p, "layout", "behind", 2)).toBeNull();
  });
  it("sets the look and the sound", () => {
    expect(after(p, "captions", "off")?.style?.captionsOn).toBe(false);
    expect(after(p, "captions", "block")?.style).toMatchObject({ captionsOn: true, look: "block" });
    expect(after(p, "accent", "url(x)")).toBeNull();
    expect(after(p, "music", "calm")?.music).toMatchObject({ mood: "calm", off: false });
    const own = { ...p, music: { mood: "drive" as const, bpm: 112, prompt: "", clipId: "mine", volume: 0.5 } };
    expect(after(own, "music", "calm")?.music).toMatchObject({ clipId: null, tracks: ["mine"] });
    expect(after(own, "music", "softer")?.music).toMatchObject({ clipId: "mine", volume: 0.3 });
    expect(after(p, "cover", "Get it back")?.cover?.title).toBe("Get it back");
  });
  it("asks for an animation where there is none", () => {
    expect(after(p, "scene", "A falling clock", 1)?.shots?.[1]).toMatchObject({ visual: "A falling clock", layout: "over", clipId: "take" });
    expect(after(p, "scene", "A falling clock", 2)?.shots?.[2]).toMatchObject({ visual: "A falling clock", role: "graphic" });
  });
});
