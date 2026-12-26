import { describe, expect, it } from "vitest";
import { cues, tidyGraphic } from "./graphics";
import { copyReel, isApproved, isFilmed, mediaOf, needsVoice, newBrief, newProject, newShot, ownTakes, relined } from "./project";
import type { Clip, Graphic, Word } from "./types";

const say = (text: string): Word[] => text.split(" ").map((t, i) => ({ text: t, start: i * 0.4, end: i * 0.4 + 0.3 }));

describe("cues", () => {
  it("shows each part as it is said", () => {
    const at = cues(["No phone", "Drink water", "Go outside"], say("First no phone, then drink some water, then go outside."), 6);
    expect(at[0]).toBeCloseTo(0.68);
    expect(at[1]).toBeCloseTo(1.48);
    expect(at[2]).toBeCloseTo(3.48);
  });
  it("spaces out parts nobody says, in order and before the end", () => {
    const at = cues(["Alpha", "Beta", "Gamma"], say("nothing here matches"), 4);
    at.forEach((t, i) => {
      if (i) expect(t).toBeGreaterThan(at[i - 1]);
      expect(t).toBeLessThan(3.5);
    });
  });
});

describe("tidyGraphic", () => {
  const g = (patch: Partial<Graphic>): Graphic => ({ kind: "list", title: "", items: [], prefix: "", suffix: "", ...patch });
  const item = (text: string, value = 0) => ({ text, value });
  it("turns down graphics with nothing to show", () => {
    expect(tidyGraphic(g({ items: [item("Only one")] }))).toBeNull();
    expect(tidyGraphic(g({ kind: "chart", items: [item("A"), item("B")] }))).toBeNull();
    expect(tidyGraphic(g({ kind: "words", title: "  " }))).toBeNull();
    expect(tidyGraphic(g({ kind: "versus", items: [item("A"), item(" ")] }))).toBeNull();
  });
  it("keeps only what fits and only real numbers", () => {
    const many = Array.from({ length: 9 }, (_, i) => item(`Bar ${i}`, i));
    expect(tidyGraphic(g({ kind: "chart", items: many }))?.items).toHaveLength(5);
    expect(tidyGraphic(g({ kind: "number", items: [item("x", NaN)] }))?.items[0].value).toBe(0);
  });
});

describe("made media", () => {
  const voice = { clipId: "v", words: [], line: "Hello", by: "sarah" as const };
  const shot = { ...newShot("Hello"), voice, picture: "p" };
  it("travels with a copied reel", () => {
    const clip = (id: string): Clip => ({
      id, projectId: "x", blob: new Blob(), name: "", duration: 1, width: 0, height: 0, hasAudio: false, poster: null,
    });
    const brief = { ...newBrief(), assets: [{ id: "a1", name: "Screenshot", why: "", clipId: "waiting" }] };
    const copy = copyReel({ ...newProject(), shots: [shot], brief }, [clip("v"), clip("p"), clip("waiting")]);
    expect(mediaOf(copy.project).sort()).toEqual(copy.clips.map((c) => c.id).sort());
    expect(mediaOf(copy.project)).not.toContain("v");
  });
  it("needs a new voice when the words or the reader change, unless footage speaks", () => {
    expect(needsVoice(shot, "sarah")).toBe(false);
    expect(needsVoice(shot, "brian")).toBe(true);
    expect(needsVoice({ ...shot, line: "Goodbye" }, "sarah")).toBe(true);
    expect(needsVoice({ ...shot, line: "Goodbye", clipId: "c" }, "sarah")).toBe(false);
    expect(needsVoice(newShot("Never made"), "sarah")).toBe(false);
  });
});

describe("a planned shot", () => {
  const graphic: Graphic = { kind: "words", title: "Hi", items: [], prefix: "", suffix: "" };
  const voice = { clipId: "v", words: [], line: "Hello", by: "me" as const };
  const base = { ...newShot("Hello"), planned: "Hello", graphic };
  it("waits for the person, whatever was planned to go over it", () => {
    expect(isFilmed({ ...base, role: "camera" })).toBe(false);
    expect(isFilmed({ ...base, role: "asset" })).toBe(false);
    expect(isFilmed({ ...base, role: "camera", clipId: "c" })).toBe(true);
  });
  it("is ready once its line is said over it", () => {
    expect(isFilmed({ ...base, role: "graphic" })).toBe(false);
    expect(isFilmed({ ...base, role: "graphic", voice })).toBe(true);
    expect(isFilmed({ ...base, role: "asset", picture: "p", voice })).toBe(true);
    expect(isFilmed({ ...base, role: "asset", clipId: "c", voiceOver: true })).toBe(false);
    expect(isFilmed({ ...base, role: "graphic", voice: { ...voice, line: "Old" } })).toBe(false);
  });
  it("never has a recorded voice replaced because another reader was picked", () => {
    expect(needsVoice({ ...base, role: "graphic", voice }, "brian")).toBe(false);
  });
  it("needs approving again when its line changes", () => {
    expect(isApproved([base, newShot()])).toBe(true);
    expect(isApproved([{ ...base, line: "Hello there" }])).toBe(false);
    expect(isApproved([newShot()])).toBe(false);
  });
});

describe("relined", () => {
  const shots = ["One.", "Two.", "Three."].map((l, i) => ({ ...newShot(l), clipId: `c${i}` }));
  const clipsOf = (lines: string[]) => relined(shots, lines.map((line) => ({ line, sources: [] }))).map((s) => s.clipId);
  it("keeps footage with its line, wherever the line goes", () => {
    expect(clipsOf(["Three.", "One.", "Two."])).toEqual(["c2", "c0", "c1"]);
    expect(clipsOf(["One.", "Three."])).toEqual(["c0", "c2"]);
    expect(clipsOf(["New.", "One.", "Two.", "Three."])).toEqual([null, "c0", "c1", "c2"]);
  });
  it("treats a reworded line as the same shot", () => {
    expect(clipsOf(["One.", "Two, but better.", "Three."])).toEqual(["c0", "c1", "c2"]);
  });
  it("never puts a take under a line that says something else", () => {
    expect(clipsOf(["Hello there.", "Two.", "Three."])).toEqual([null, "c1", "c2"]);
    expect(relined([{ ...shots[0], clipId: null }], [{ line: "Hello there." }])[0].id).toBe(shots[0].id);
  });
});

describe("ownTakes", () => {
  it("counts footage and their own voice, not what was made or is kept in the brief", () => {
    const voice = { clipId: "v", words: [], line: "One.", by: "me" as const };
    const brief = { ...newBrief(), assets: [{ id: "a", name: "App", why: "", clipId: "shown" }] };
    const shots = [
      { ...newShot("One."), clipId: "take", voice },
      { ...newShot("Two."), clipId: "shown", voice: { ...voice, clipId: "made", by: "sarah" as const } },
    ];
    expect(ownTakes({ shots, brief })).toEqual(["take", "v"]);
  });
});
