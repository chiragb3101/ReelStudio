import { describe, expect, it } from "vitest";
import { newShot } from "./project";
import { fitRecipe, heroOptions, isLight, isSticker, relayout, styleOf } from "./setup";
import { aboutOf, NOBODY, readProfile } from "./profile";
import type { Art, Hero, Shot } from "./types";

const planned = (role: Shot["role"]) => ({ role: role ?? "camera", layout: "behind" as const, visual: "A tag" });
const art: Art = { code: "function draw(t){}", sounds: [], speaks: false, line: "Line", layout: "over" };
const shot = (more: Partial<Shot>): Shot => ({ ...newShot("Line"), role: "camera", planned: "Line", ...more });

describe("what the person chose about the layout", () => {
  it("beats what the plan says", () => {
    expect(fitRecipe(planned("camera"), "mix")).toEqual(planned("camera"));
    expect(fitRecipe(planned("camera"), "top")).toMatchObject({ role: "camera", layout: "below", visual: "A tag" });
    expect(fitRecipe(planned("camera"), "bottom").layout).toBe("above");
    expect(fitRecipe(planned("graphic"), "light")).toMatchObject({ role: "camera", layout: "over" });
    expect(fitRecipe(planned("graphic"), "none")).toMatchObject({ role: "camera", layout: "full", visual: "" });
    expect(fitRecipe(planned("camera"), "motion").role).toBe("graphic");
    // Something of their own is always shown.
    expect(fitRecipe(planned("asset"), "none").role).toBe("asset");
  });
  it("can be changed later without touching a take or a voice", () => {
    const shots = [shot({ clipId: "c", layout: "below", visual: "A tag" }), shot({ role: "graphic", layout: "full" }), shot({ clipId: "d", layout: "over", visual: "", art })];
    const [first, second, third] = relayout(shots, "mix", "light");
    expect(first).toMatchObject({ clipId: "c", layout: "over", visual: "A tag" });
    expect(second).toBe(shots[1]);
    // A busy scene over the person is not a light one.
    expect(third.art).toBeNull();
    expect(third.visual).not.toBe("");
    expect(relayout([first], "light", "none")[0]).toMatchObject({ layout: "full", clipId: "c" });
  });
  it("only calls an animation light where the person fills the frame", () => {
    const setup = { recipe: "light", motion: "auto", hero: null, bed: "soft", reader: "app", done: true } as const;
    expect(isLight(setup, "over")).toBe(true);
    expect(isLight(setup, "scene")).toBe(false);
    expect(isLight(undefined, "over")).toBe(false);
  });
  it("takes the director's style only when none was picked", () => {
    const setup = { recipe: "mix", motion: "auto", hero: null, bed: "soft", reader: "app", done: true } as const;
    const look = { bg: "", alt: "", ink: "", pop: "", motif: "", style: "collage" } as const;
    expect(styleOf({ setup, look })).toBe("collage");
    expect(isSticker({ setup, look })).toBe(true);
    expect(styleOf({ setup: { ...setup, motion: "type" }, look })).toBe("type");
    expect(styleOf({})).toBe("auto");
  });
  it("turns a character into code that is only data", () => {
    const hero: Hero = { name: "Mira", note: "", hair: "bun", skin: 3, top: "#2E7D6B", hairColor: "#1B1B1B", glasses: true, beard: false };
    expect(heroOptions(hero)).toBe('{hair:"bun",skin:3,top:"#2E7D6B",hairColor:"#1B1B1B",glasses:true}');
  });
});

describe("the profile", () => {
  it("survives whatever is in storage", () => {
    for (const text of ["", "null", "{", "[1]", '{"name":5}']) expect(readProfile(text)).toEqual(NOBODY);
    expect(readProfile('{"name":"Asha","extra":1}')).toEqual({ ...NOBODY, name: "Asha" });
  });
  it("only says what was filled in", () => {
    expect(aboutOf(NOBODY)).toBe("");
    expect(aboutOf({ ...NOBODY, does: " I build apps ", viewers: "Founders" })).toBe("What they do: I build apps\nWho watches: Founders");
  });
});
