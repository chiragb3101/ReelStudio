import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { drawnAs } from "@/core/hooks";
import type { SceneRequest } from "@/core/ai-contract";
import { ICONS } from "./icons";
import { MOTIONS } from "@/core/types";
import { KIT, scenePrompt } from "./scene-prompt";
import { STYLES } from "./styles";

const stage = readFileSync("public/stage.js", "utf8");

describe("the scene kit", () => {
  it("is described to the model as it is on the stage", () => {
    const kit = /return \{\n\s+c, W, H([\s\S]*?)\n\s+\};/.exec(stage)?.[1] ?? "";
    const helpers = kit.split(",").map((n) => n.split(":")[0].trim()).filter((n) => /^[a-z]\w*$/.test(n));
    expect(helpers.length).toBeGreaterThan(25);
    for (const name of helpers) expect(KIT, name).toMatch(new RegExp(`\\b${name}\\(`));
  });
  it("offers only icons there are", () => {
    for (const name of ICONS.split(/[\s,]+/).filter(Boolean)) expect(stage, name).toContain(`"${name}": "M`);
  });
});

const asked = (more: Partial<SceneRequest>): SceneRequest => ({
  task: "scene", line: "You changed everything", lang: "en", visual: "A pawn", layout: "scene", light: false, motion: "auto",
  look: { bg: "#FFFFFF", alt: "#000000", ink: "#000000", pop: "#E03A2A", motif: "Paper", accent: "#F5B324", lettering: "condensed" },
  seconds: 3, words: [], before: "", after: "", picture: "", pictureSize: "", photos: [], sources: [], first: true, last: false, now: "", ask: "", error: "", frames: [], ...more,
});
const whole = (r: SceneRequest) => Object.values(scenePrompt(r, ICONS)).join("\n");

describe("the scene prompt", () => {
  it("teaches each style with its own example, which only calls what there is", () => {
    for (const motion of MOTIONS) {
      const { scene, example } = STYLES[motion];
      const prompt = whole(asked({ motion }));
      expect(prompt).toContain(example.code);
      expect(prompt).toContain(scene);
      expect(() => new Function(example.code)).not.toThrow();
    }
  });
  it("says which photographs there are, or that there are none", () => {
    expect(whole(asked({}))).toContain("No photographs were found");
    const some = whole(asked({ photos: [{ name: "photo1", what: "chess pawn", cut: true, person: false }], sheet: "data:image/jpeg;base64,AA" }));
    expect(some).toContain("photo1 (chess pawn, cut out of its background)");
    expect(some).toContain("sheet");
  });
});

describe("the first picture that was chosen", () => {
  it("is built by the first scene and no other", () => {
    expect(whole(asked({ first: true, seen: "uncover" }))).toContain(drawnAs("uncover"));
    expect(whole(asked({ first: false, seen: "uncover" }))).not.toContain(drawnAs("uncover"));
  });
});
