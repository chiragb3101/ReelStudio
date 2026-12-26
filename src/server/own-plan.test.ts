// @vitest-environment node
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as aiState, POST as askAi } from "@/app/api/ai/route";
import { GET, POST } from "@/app/api/plan/route";
import type { PlansState } from "@/core/plans";
import { askPlan, readClaude, readCodex } from "./own-plan";

let bin = "";
/** Puts a stand-in for the official program first on the PATH. It writes down how it was run. */
function program(name: "claude" | "codex", status: string, says: unknown[], code = 0) {
  const file = join(bin, name);
  writeFileSync(
    file,
    `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("status")) { console.log(${JSON.stringify(status)}); process.exit(0); }
const input = fs.readFileSync(0, "utf8");
const at = args.indexOf("--system-prompt-file");
fs.writeFileSync(${JSON.stringify(join(bin, `${name}.json`))}, JSON.stringify({ args, input, env: process.env, cwd: process.cwd(), system: at < 0 ? "" : fs.readFileSync(args[at + 1], "utf8") }));
console.log(${JSON.stringify(says.map((s) => JSON.stringify(s)).join("\n"))});
process.exit(${code});
`,
  );
  chmodSync(file, 0o755);
}
interface Seen { args: string[]; input: string; env: Record<string, string>; cwd: string; system: string }
const seen = (name: string) => JSON.parse(readFileSync(join(bin, `${name}.json`), "utf8")) as Seen;
const SUBSCRIBED = '{\n "loggedIn": true,\n "authMethod": "claude.ai"\n}';
const answered = (structured_output: unknown) => ({ type: "result", is_error: false, result: "", structured_output });

const ask = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3131${path}`, {
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    headers: { host: "localhost:3131", origin: "http://localhost:3131", ...headers },
  });
const state = async (r: Response) => ((await r.json()) as { result: PlansState }).result;
const signal = AbortSignal.timeout(20_000);

beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "reelstudio-test-"));
  vi.stubEnv("PATH", [bin, dirname(process.execPath)].join(delimiter));
  vi.stubEnv("REELSTUDIO_LOCAL", "1");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("ELEVENLABS_API_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  program("claude", SUBSCRIBED, [answered({ questions: [], assets: [] })]);
  program("codex", "Logged in using ChatGPT", [{ type: "item.completed", item: { type: "agent_message", text: "{}" } }]);
});
afterEach(() => {
  rmSync(bin, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("whose plan may be used", () => {
  it("offers both plans on the person's own computer and remembers the one they chose", async () => {
    expect(await state(await GET(ask("/api/plan")))).toMatchObject({ local: true, using: "claude" });
    const picked = await POST(ask("/api/plan", { do: "use", plan: "chatgpt" }));
    expect(picked.headers.get("set-cookie")).toMatch(/reelstudio-plan=chatgpt;.*HttpOnly; SameSite=Strict/);
    expect((await state(picked)).using).toBe("chatgpt");
    expect((await state(await GET(ask("/api/plan", undefined, { cookie: "a=b; reelstudio-plan=chatgpt" })))).using).toBe("chatgpt");
  });

  it("never touches a plan on a hosted server, or for a page elsewhere", async () => {
    const hosted = { local: false, using: null, plans: [] };
    expect(await state(await GET(ask("/api/plan", undefined, { host: "evil.test:3131" })))).toEqual(hosted);
    expect((await POST(ask("/api/plan", { do: "use", plan: "claude" }, { host: "evil.test:3131", origin: "http://evil.test:3131" }))).status).toBe(403);
    expect((await POST(ask("/api/plan", { do: "use", plan: "claude" }, { origin: "https://evil.test" }))).status).toBe(403);
    vi.stubEnv("VERCEL", "1");
    expect(await state(await GET(ask("/api/plan")))).toEqual(hosted);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("REELSTUDIO_LOCAL", "");
    expect(await state(await GET(ask("/api/plan")))).toEqual(hosted);
    expect((await askAi(ask("/api/ai", { task: "questions", idea: "Charge more", tone: "direct" }))).status).toBe(503);
    expect(existsSync(join(bin, "claude.json"))).toBe(false);
  });

  it("does not count a login that is billed by use, or a program that is missing", async () => {
    program("claude", '{"loggedIn": true, "authMethod": "api_key"}', []);
    rmSync(join(bin, "codex"));
    expect(await state(await GET(ask("/api/plan")))).toEqual({
      local: true,
      using: null,
      plans: [{ id: "claude", installed: true, signedIn: false }, { id: "chatgpt", installed: false, signedIn: false }],
    });
  });
});

describe("asking a plan", () => {
  it("writes through /api/ai with no key at all", async () => {
    await GET(ask("/api/plan"));
    expect(await (await aiState(ask("/api/ai"))).json()).toEqual({ available: true, copiesVoices: false, composes: false, local: true });
    const reply = await askAi(ask("/api/ai", { task: "questions", idea: "Founders undercharge", tone: "direct" }));
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ result: { questions: [], assets: [] } });
    // Pictures cannot come from a plan.
    expect((await askAi(ask("/api/ai", { task: "music", prompt: "Drums", bpm: 100, seconds: 20 }))).status).toBeGreaterThanOrEqual(400);
  });

  it("gives Claude no tools and none of this app's keys, and leaves nothing behind", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "bill-me");
    vi.stubEnv("ELEVENLABS_API_KEY", "voice-key");
    vi.stubEnv("OPENROUTER_API_KEY", "router-key");
    await askPlan("claude", { system: "Be brief.", user: "Hi", schema: { type: "object" }, pictures: ["data:image/jpeg;base64,QUJD"] }, signal);
    const { args, env, input, cwd, system } = seen("claude");
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args).toContain("--safe-mode");
    expect(Object.values(env).join(" ")).not.toMatch(/bill-me|voice-key|router-key/);
    expect(system).toBe("Be brief.");
    expect(input).toContain('"data":"QUJD"');
    expect(existsSync(cwd)).toBe(false);
  });

  it("gives Codex no commands and a read-only folder", async () => {
    vi.stubEnv("OPENAI_API_KEY", "bill-me");
    expect((await askPlan("chatgpt", { system: "Be brief.", user: "Hi", schema: { type: "object" } }, signal)).text).toBe("{}");
    const { args, env, input } = seen("codex");
    expect(args.join(" ")).toContain("-s read-only");
    expect(args.join(" ")).toContain("--disable shell_tool");
    expect(Object.values(env)).not.toContain("bill-me");
    expect(input).toBe("Be brief.\n\nHi");
  });

  it("tells the person when the plan is used up", async () => {
    program("claude", SUBSCRIBED, [{ type: "result", is_error: true, result: "You've hit your session limit · resets 4:10pm (Asia/Kolkata)" }], 1);
    await GET(ask("/api/plan"));
    const reply = await askAi(ask("/api/ai", { task: "questions", idea: "Founders undercharge", tone: "direct" }));
    expect(reply.status).toBe(429);
    expect(await reply.text()).toContain("Your Claude plan has reached its limit until 4:10pm (Asia/Kolkata).");
  });
});

describe("reading what came back", () => {
  const lines = (...rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join("\n");

  it("only trusts links the search really returned", () => {
    const search = { type: "user", message: { content: [{ type: "tool_result", content: 'Results\nLinks: [{"title":"Pew","url":"https://pew.test/a"},{"title":"Other","url":"https://other.test"}]\nMore' }] } };
    const told = readClaude(lines(search, { type: "result", result: "See https://pew.test/a and https://made-up.test" }));
    expect(told.pages).toEqual([{ title: "Pew", url: "https://pew.test/a", text: "" }]);
    const codex = readCodex(
      lines(
        { type: "item.completed", item: { type: "web_search", action: { url: "https://pew.test/a" } } },
        { type: "item.completed", item: { type: "agent_message", text: "See https://pew.test/a and https://made-up.test" } },
      ),
    );
    expect(codex.pages.map((p) => p.url)).toEqual(["https://pew.test/a"]);
  });

  it("says what went wrong in words the person can act on", () => {
    expect(() => readCodex(lines({ type: "turn.failed", error: { message: "You've hit your usage limit. Upgrade, or try again at 4:14 AM." } }))).toThrow(
      "Your ChatGPT plan has reached its limit until 4:14 AM. Switch plans under My reels, or go on later.",
    );
    expect(() => readClaude(lines({ type: "result", is_error: true, result: "Invalid credentials · Please run /login. 401" }))).toThrow("Claude signed you out. Sign in again under My reels.");
    expect(() => readClaude("nonsense")).toThrow("claude: nonsense");
  });
});
