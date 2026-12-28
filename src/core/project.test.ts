import { describe, expect, it } from "vitest";
import { hooksFor, newBrief, newShot, opens, reworded, talked, writingAt } from "./project";
import type { Outline } from "./types";

const outline: Outline = { angle: "One idea", format: "turn", beats: [{ part: "hook", what: "It broke.", missing: "", answer: "" }] };

describe("writingAt", () => {
  it("works out where an older reel was", () => {
    expect(writingAt({ shots: [] })).toBe("idea");
    expect(writingAt({ shots: [newShot("A line.")] })).toBe("script");
    const asked = { ...newBrief(), questions: [{ text: "Who?", options: [], answer: "" }] };
    expect(writingAt({ shots: [], brief: asked })).toBe("questions");
    expect(writingAt({ shots: [], brief: { ...asked, at: -1 } })).toBe("idea");
  });
  it("goes back to where they were, but never to something that is gone", () => {
    expect(writingAt({ shots: [newShot("A line.")], brief: { ...newBrief(), view: "idea" } })).toBe("idea");
    expect(writingAt({ shots: [], brief: { ...newBrief(), view: "outline" } })).toBe("idea");
    expect(writingAt({ shots: [], brief: { ...newBrief(), view: "outline", outline } })).toBe("outline");
  });
});

it("knows when hooks no longer fit", () => {
  const p = { language: "en", brief: { ...newBrief(), outline } };
  const now = hooksFor(p);
  expect(hooksFor({ ...p, brief: talked(p.brief, "hi", "hello") })).toBe(now);
  expect(hooksFor({ ...p, language: "hinglish" })).not.toBe(now);
  expect(hooksFor({ ...p, brief: { ...p.brief, outline: { ...outline, beats: [{ ...outline.beats[0], answer: "In May" }] } } })).not.toBe(now);
});

it("takes the source along with a figure", () => {
  const source = { title: "Study", url: "https://a.test/1" };
  const shots = [newShot("It broke."), { ...newShot("40 percent do."), sources: [source] }];
  expect(reworded(shots, shots[0].id, " 40 percent, gone. ")[0]).toMatchObject({ line: "40 percent, gone.", sources: [source] });
  expect(reworded(shots, shots[1].id, "Most do.")[1].sources).toEqual([]);
  expect(opens({ line: "A.", seen: "result", see: " " })).toEqual({});
});
