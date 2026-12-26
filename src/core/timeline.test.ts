import { describe, expect, it } from "vitest";
import { place } from "./draw";
import { cutOneTake } from "./one-take";
import { countWords, newShot, splitIntoLines } from "./project";
import { buildTimeline, segmentAt, trimToSpeech } from "./timeline";
import { FRAME_H, FRAME_W, type Shot, type Word } from "./types";

const shot = (patch: Partial<Shot>): Shot => ({ ...newShot("A line to say"), ...patch });

describe("buildTimeline", () => {
  const clips = new Map([["a", { duration: 5 }], ["b", { duration: 2 }]]);
  it("lays trimmed clips end to end in whole frames and skips unfilmed shots", () => {
    const t = buildTimeline(
      {
        shots: [
          shot({ clipId: "a", trimStart: 1, trimEnd: 3.01 }),
          shot({}),
          shot({ clipId: "missing", trimEnd: 3 }),
          shot({ clipId: "b", trimStart: 0, trimEnd: 9 }),
        ],
      },
      clips,
    );
    expect(t.segments.map((s) => [s.startFrame, s.frames, s.sourceStart])).toEqual([[0, 60, 1], [60, 60, 0]]);
    expect(t.frames).toBe(120);
    expect(segmentAt(t, 60)).toBe(t.segments[1]);
    expect(segmentAt(t, 120)).toBeUndefined();
  });
  it("gives text cards time to be read", () => {
    const t = buildTimeline({ shots: [shot({ card: true, line: "Raise your price" })] }, clips);
    expect(t.segments[0].kind).toBe("card");
    expect(t.seconds).toBeGreaterThanOrEqual(1.6);
  });
  const graphic = { kind: "words" as const, title: "Raise it", items: [], prefix: "", suffix: "" };
  const words = [{ text: "Raise", start: 0.1, end: 0.4 }];
  const voice = { clipId: "b", words, line: "A line to say", by: "sarah" as const };
  it("makes a scene last as long as its voice, plus a breath", () => {
    const [s] = buildTimeline({ shots: [shot({ graphic, voice })] }, clips).segments;
    expect(s).toMatchObject({ kind: "scene", frames: 68 + 15, sound: { clipId: "b", start: 0 }, words });
  });
  it("leaves the silence around a recorded voice out", () => {
    const said = { ...voice, by: "me" as const, start: 0.5, end: 1.5 };
    const [s] = buildTimeline({ shots: [shot({ role: "graphic", graphic, voice: said })] }, clips).segments;
    expect(s).toMatchObject({ frames: 38 + 15, sound: { clipId: "b", start: 0.5 } });
  });
  it("leaves out planned shots nobody filmed yet", () => {
    expect(buildTimeline({ shots: [shot({ role: "camera", graphic }), shot({ role: "asset", graphic })] }, clips).segments).toEqual([]);
  });
  it("shows a scene without a voice, silently, with its words spread out", () => {
    const [s] = buildTimeline({ shots: [shot({ graphic, voice: { ...voice, clipId: "gone" } })] }, clips).segments;
    expect(s).toMatchObject({ kind: "scene", sound: null });
    expect(s.words).toHaveLength(4);
  });
  it("puts footage in place of a scene, under either sound", () => {
    const filmed = shot({ graphic, voice, clipId: "a", trimStart: 1, trimEnd: 4 });
    const own = buildTimeline({ shots: [filmed] }, clips).segments[0];
    expect(own).toMatchObject({ kind: "clip", frames: 90, sound: { clipId: "a", start: 1 } });
    const over = buildTimeline({ shots: [{ ...filmed, voiceOver: true }] }, clips).segments[0];
    expect(over).toMatchObject({ kind: "clip", frames: 68, sourceStart: 1, sourceEnd: 4, sound: { clipId: "b", start: 0 } });
  });
  it("tells a shot how the next one arrives", () => {
    const t = buildTimeline({ shots: [shot({ graphic }), shot({ graphic, transition: "wipe" })] }, clips);
    expect(t.segments.map((s) => s.leaves)).toEqual(["wipe", "cut"]);
  });
  it("survives a trim that is inside out", () => {
    const t = buildTimeline({ shots: [shot({ clipId: "a", trimStart: 4, trimEnd: 2 })] }, clips);
    expect(t.frames).toBeGreaterThan(0);
    expect(t.segments[0].sourceStart).toBeLessThan(2);
  });
});

describe("trimToSpeech", () => {
  it("leaves air around the words and stays inside the clip", () => {
    expect(trimToSpeech([{ start: 1, end: 2 }, { start: 3, end: 4.9 }], 5)).toEqual({ start: 0.85, end: 5 });
  });
  it("keeps the whole clip when nobody speaks", () => {
    expect(trimToSpeech([], 4)).toEqual({ start: 0, end: 4 });
  });
});

describe("splitIntoLines", () => {
  it("uses the writer's own line breaks", () => {
    expect(splitIntoLines("One.\n\n Two. Still two.")).toEqual(["One.", "Two. Still two."]);
  });
  it("gives the hook its own shot, keeps decimals whole and loses no words", () => {
    const text =
      "You are too cheap. I charged $1.5k for years. Then I doubled it, and two clients left. I made more money anyway! Try it on your next quote.";
    const lines = splitIntoLines(text);
    expect(lines[0]).toBe("You are too cheap.");
    expect(lines.join(" ")).toBe(text);
    lines.forEach((l) => expect(countWords(l)).toBeLessThanOrEqual(22));
  });
  it("handles empty text", () => expect(splitIntoLines("  \n ")).toEqual([]));
});

describe("cutOneTake", () => {
  const say = (text: string): Word[] =>
    text.split(" ").map((t, i) => ({ text: t, start: i, end: i + 0.8 }));
  const lines = ["You are too cheap.", "I doubled my price.", "Nobody ever says this bit.", "Try it today."];
  it("finds each line, drops the chatter around them and reports what was not said", () => {
    const heard = say("okay rolling you are too cheap I doubled my price honestly try it today right cut");
    const cuts = cutOneTake(heard, lines, 20);
    expect(cuts.map((c) => c.lineIndex)).toEqual([0, 1, 3]);
    expect(cuts[0].words[0].text).toBe("you");
    expect(cuts[1].words.at(-1)?.text).toBe("honestly");
    expect(cuts[2].words.at(-1)?.text).toBe("today");
    cuts.forEach((c, i) => {
      expect(c.end).toBeGreaterThan(c.start);
      if (i) expect(c.start).toBeGreaterThanOrEqual(cuts[i - 1].end);
    });
  });
  it("returns nothing when the video is about something else", () => {
    expect(cutOneTake(say("completely different words here"), lines, 5)).toEqual([]);
  });
});

describe("place", () => {
  it("fills the frame from a landscape clip and honours the focus", () => {
    const left = place(1920, 1080, "fill", 0, 1);
    expect(left.h).toBeCloseTo(FRAME_H);
    expect(left.x).toBeCloseTo(0);
    const right = place(1920, 1080, "fill", 1, 1);
    expect(right.x + right.w).toBeCloseTo(FRAME_W);
  });
  it("shows the whole clip when fitting", () => {
    const box = place(1920, 1080, "fit", 0, 1);
    expect(box.w).toBeCloseTo(FRAME_W);
    expect(box.y).toBeGreaterThan(0);
  });
});
