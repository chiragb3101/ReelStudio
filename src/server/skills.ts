import { readFileSync } from "node:fs";
import { join } from "node:path";

/** One file of `skills/`, without its header, with `{{name}}` filled in. Read once, when the server starts. */
export function skill(file: string, slots: Record<string, string> = {}): string {
  const text = readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), "skills", file), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
  return text
    .replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      if (!(name in slots)) throw new Error(`skills/${file} asks for {{${name}}}, which nobody gives it`);
      return slots[name];
    })
    .trim();
}
