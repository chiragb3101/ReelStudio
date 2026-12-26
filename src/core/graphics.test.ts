import { describe, expect, it } from "vitest";
import { cues, tidyGraphic } from "./graphics";
import { copyReel, mediaOf, needsVoice, newProject, newShot } from "./project";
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
    const copy = copyReel({ ...newProject(), shots: [shot] }, [clip("v"), clip("p")]);
    expect(mediaOf(copy.project.shots[0]).sort()).toEqual(copy.clips.map((c) => c.id).sort());
    expect(mediaOf(copy.project.shots[0])).not.toContain("v");
  });
  it("needs a new voice when the words or the reader change, unless footage speaks", () => {
    expect(needsVoice(shot, "sarah")).toBe(false);
    expect(needsVoice(shot, "brian")).toBe(true);
    expect(needsVoice({ ...shot, line: "Goodbye" }, "sarah")).toBe(true);
    expect(needsVoice({ ...shot, line: "Goodbye", clipId: "c" }, "sarah")).toBe(false);
    expect(needsVoice(newShot("Never made"), "sarah")).toBe(false);
  });
});
