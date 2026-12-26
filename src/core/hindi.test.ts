import { describe, expect, it } from "vitest";
import { alignTokens, withScriptSpelling } from "./captions";
import { latin, soundsLike } from "./hindi";

describe("Hindi in Latin letters", () => {
  it.each([
    ["मैं", "main"],
    ["करना", "karna"],
    ["घर", "ghar"],
    ["दोस्त", "dost"],
    ["समय", "samay"],
    ["फ़ोन", "fon"],
    ["app बनाया", "app banaya"],
  ])("reads %s as %s", (hindi, expected) => expect(latin(hindi)).toBe(expected));

  it.each([
    ["नहीं", "nahi"],
    ["महीने", "mahine"],
    ["वाला", "wala"],
    ["ज़्यादा", "zyada"],
  ])("hears %s and %s as the same word", (a, b) => expect(soundsLike(a)).toBe(soundsLike(b)));

  it("finds what was heard in Hindi in a line typed in Latin letters", () => {
    const script = "Maine teen mahine lagaye yeh app banane mein".split(" ");
    const heard = "मैंने तीन महीने लगाए ये ऐप बनाने में".split(" ");
    expect(alignTokens(heard, script).filter((i) => i >= 0).length).toBeGreaterThanOrEqual(7);
    const words = heard.map((text, i) => ({ text, start: i, end: i + 0.9 }));
    expect(withScriptSpelling(words, script.join(" ")).map((w) => w.text)).toEqual(script);
  });
});
