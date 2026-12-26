import { describe, expect, it } from "vitest";
import { alignTokens, findSpeech, paginate, retime, snapToSpeech, spread, tokenize, withScriptSpelling, wordsWithin } from "./captions";
import type { Word } from "./types";

const say = (text: string, start = 0, step = 0.4): Word[] =>
  text.split(" ").map((t, i) => ({ text: t, start: start + i * step, end: start + (i + 1) * step }));
const texts = (words: Word[]) => words.map((w) => w.text).join(" ");
const inOrder = (words: Word[]) =>
  words.every((w, i) => w.end > w.start && (i === 0 || w.start >= words[i - 1].start));

describe("tokenize", () => {
  it("keeps stand-alone punctuation with the word before it", () => {
    expect(tokenize("price — not  time")).toEqual(["price —", "not", "time"]);
  });
  it("keeps Devanagari words whole", () => {
    expect(tokenize("कीमत बढ़ाओ।")).toEqual(["कीमत", "बढ़ाओ।"]);
  });
});

describe("alignTokens", () => {
  it("matches in order across insertions and near-misses", () => {
    expect(alignTokens(["Founders", "really", "undercharge"], ["founder", "undercharge."])).toEqual([0, -1, 1]);
  });
  it("matches nothing between unrelated text", () => {
    expect(alignTokens(["apple"], ["zebra"])).toEqual([-1]);
  });
});

describe("withScriptSpelling", () => {
  it("takes the script's spelling but keeps ad-libs and never adds unsaid words", () => {
    const heard = say("so taiyo raised its price twise");
    expect(texts(withScriptSpelling(heard, "Taiyo raised its price, twice, last year."))).toBe(
      "so Taiyo raised its price, twice,",
    );
  });
  it("keeps the heard timing", () => {
    const heard = say("hello world", 2);
    expect(withScriptSpelling(heard, "Hello, world!")[1]).toMatchObject({ text: "world!", start: 2.4 });
  });
});

describe("withScriptSpelling on split words", () => {
  it("rejoins words the model heard as two", () => {
    expect(texts(withScriptSpelling(say("so here is what you under charge for"), "So here's what you undercharge for —"))).toBe(
      "So here's what you undercharge for",
    );
  });
});

describe("withScriptSpelling on misheard words", () => {
  it("trusts the script over one odd word beside words that follow it", () => {
    const text = (heard: string, script: string) => texts(withScriptSpelling(say(heard), script));
    expect(text("scrolling in bag one change", "Scrolling in bed? One change")).toBe("Scrolling in bed? One change");
    expect(text("زوماتو discounts band kiye", "Zomato discounts band kiye")).toBe("Zomato discounts band kiye");
  });
  it("prefers the script when the sound is close, and what was said when it is not", () => {
    const script = "Most founders undercharge because they price time.";
    expect(texts(withScriptSpelling(say("most founders on the charge because they price time"), script))).toBe(script);
    expect(texts(withScriptSpelling(say("most founders really struggle because they price time"), script))).toBe(
      "Most founders really struggle because they price time.",
    );
  });
});

describe("snapToSpeech", () => {
  it("starts the first word after a pause with the sound, and leaves the rest", () => {
    const words = [{ text: "a", start: 1.3, end: 1.6 }, { text: "b", start: 1.6, end: 2 }, { text: "c", start: 4.2, end: 4.5 }];
    const out = snapToSpeech(words, [{ start: 1, end: 2 }, { start: 4, end: 5 }]);
    expect(out.map((w) => w.start)).toEqual([1, 1.6, 4]);
  });
});

describe("retime", () => {
  it("keeps timing for untouched words when one is corrected", () => {
    const out = retime(say("I lost two clients"), "I lost three clients");
    expect(texts(out)).toBe("I lost three clients");
    expect(out[3]).toMatchObject({ start: 1.2000000000000002 });
    expect(out[2].start).toBeCloseTo(0.8);
  });
  it("makes room for added words at the start, middle and end", () => {
    const out = retime(say("lost two clients", 1), "I lost two good clients today friend");
    expect(texts(out)).toBe("I lost two good clients today friend");
    expect(inOrder(out)).toBe(true);
  });
  it("clears captions when the text is emptied", () => {
    expect(retime(say("a b"), "  ")).toEqual([]);
  });
});

describe("spread", () => {
  it("skips the pause between two stretches of speech", () => {
    const out = spread(["one", "two", "six", "ten"], [{ start: 1, end: 2 }, { start: 5, end: 6 }]);
    expect(out[0].start).toBeCloseTo(1);
    expect(out[2].start).toBeGreaterThanOrEqual(5);
    expect(out[3].end).toBeCloseTo(6);
  });
  it("returns nothing when nobody speaks", () => {
    expect(spread(["one"], [])).toEqual([]);
  });
});

describe("findSpeech", () => {
  const rate = 16000;
  it("finds the loud part of a clip over room noise", () => {
    const s = Float32Array.from({ length: rate * 3 }, (_, i) => {
      const loud = i > rate && i < rate * 2 ? 0.3 : 0.002;
      return Math.sin(i / 8) * loud;
    });
    const regions = findSpeech(s, rate);
    expect(regions).toHaveLength(1);
    expect(regions[0].start).toBeCloseTo(1, 1);
    expect(regions[0].end).toBeCloseTo(2, 1);
  });
  it("finds nothing in silence", () => {
    expect(findSpeech(new Float32Array(rate), rate)).toEqual([]);
  });
  it("keeps continuous speech with no quiet part", () => {
    const s = Float32Array.from({ length: rate }, (_, i) => Math.sin(i / 8) * 0.3);
    expect(findSpeech(s, rate)[0].end).toBeGreaterThan(0.9);
  });
});

describe("paginate", () => {
  it("breaks on sentence ends, pauses and length, and loses no words", () => {
    const words = [...say("I doubled it. Then two clients left me quickly"), ...say("Good.", 9)];
    const pages = paginate(words);
    expect(pages[0].words.map((w) => w.text)).toEqual(["I", "doubled", "it."]);
    expect(pages.at(-1)?.words).toHaveLength(1);
    expect(pages.flatMap((p) => p.words)).toEqual(words);
    pages.forEach((p, i) => expect(p.end).toBeLessThanOrEqual(pages[i + 1]?.start ?? Infinity));
  });
});

describe("wordsWithin", () => {
  it("drops words trimmed off either end and keeps ones partly heard", () => {
    const words = ["one", "two", "three", "four"].map((text, i) => ({ text, start: i * 0.5, end: i * 0.5 + 0.4 }));
    expect(wordsWithin(words, 0.45, 1.2).map((w) => w.text)).toEqual(["two", "three"]);
  });
});
