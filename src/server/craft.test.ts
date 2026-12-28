import { describe, expect, it } from "vitest";
import { faultsOf } from "./craft";
import { OPENINGS } from "./openings";

describe("faultsOf", () => {
  it("leaves a clean draft alone", () => {
    expect(faultsOf(["I kept losing my week, so I built an app.", "It shows the whole week on one screen.", "Send this to whoever still plans in their head."])).toEqual([]);
    expect(faultsOf([])).toEqual([]);
  });
  it("names what can be measured, by line", () => {
    const faults = faultsOf(["Here’s the thing nobody ever told me about how to plan a whole week properly.", "It's not a calendar, it's a habit.", "One. Two.", "Three.", "Four."]).join("\n");
    expect(faults).toContain("Line 1 has 15 words");
    expect(faults).toContain('Line 1 says "here\'s the thing"');
    expect(faults).toContain('Line 2 uses "it\'s not this');
    expect(faults).toContain("Lines 3 to 5 are three fragments");
  });
  it("does not let an opening be somebody else's", () => {
    const real = OPENINGS.find((o) => o.way === "likeness")?.line ?? "";
    expect(faultsOf([real, "It really is that small."]).join("\n")).toContain("somebody else's");
    expect(faultsOf(["If your street kept one jar, nobody would fear a flood.", "It is that small."])).toEqual([]);
  });
  it("hears lines that all sound the same", () => {
    const same = faultsOf(["We make the plan on Monday morning.", "We take the list to the kitchen.", "We cross three things off the page.", "We hang the page on the fridge.", "We look at it again on Friday."]).join("\n");
    expect(same).toContain("Every line has");
    expect(same).toContain('begin with "we"');
  });
  it("finds a script that is too long, and dashes", () => {
    const faults = faultsOf(["A short start.", ...Array.from({ length: 11 }, () => Array.from({ length: 15 }, () => "word").join(" ")), "One — two."]).join("\n");
    expect(faults).toMatch(/words in total is too long/);
    expect(faults).toContain("has a dash");
  });
});
