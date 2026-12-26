import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ICONS } from "./icons";
import { KIT } from "./scene-prompt";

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
