import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skill } from "./skills";
import * as craft from "./craft";

describe("skills", () => {
  it("leaves the header out and fills every slot", () => {
    for (const text of Object.values(craft).filter((v) => typeof v === "string")) {
      expect(text).not.toMatch(/^---|\{\{/);
      expect(text.length).toBeGreaterThan(20);
    }
    expect(() => skill("hook/SKILL.md")).toThrow(/asks for/);
  });
  it("says what each agent is for", () => {
    for (const dir of readdirSync("skills", { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "languages")) {
      expect(readFileSync(`skills/${dir.name}/SKILL.md`, "utf8")).toMatch(/^---\nname: .+\ndescription: .+\n---\n/);
    }
  });
});
