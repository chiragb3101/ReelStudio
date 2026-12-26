import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { PLANS, type Plan, type PlansState } from "@/core/plans";
import type { Found } from "./prompts";

/*
 * Writing on somebody's own Claude or ChatGPT subscription, by running the official Claude Code or Codex
 * program they signed in to. ReelStudio never sees that sign-in. It only works when the app runs on their
 * own computer, for them alone: a plan may not be used for other people, so a hosted server never gets here.
 */
export const isLocal = () => process.env.REELSTUDIO_LOCAL === "1" && !process.env.VERCEL;

/** Asked for by this computer itself. A page elsewhere that points its own name at 127.0.0.1 is not. */
export function fromHere(request: Request): boolean {
  const host = request.headers.get("host") ?? "";
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

/** The plan has nothing left for now, or was signed out. The message is for the person. */
export class PlanError extends Error {}

const PROGRAM: Record<Plan, string> = { claude: "claude", chatgpt: "codex" };
/** Never the keys this app was given, nor one that would turn a plan into a bill. */
const HIDDEN = /^(ANTHROPIC_|CLAUDE|OPENAI_|CODEX_API|OPENROUTER_|ELEVENLABS_|INSTAGRAM_|UPSTASH_|NODE_OPTIONS$|PORT$)/;
const KEPT = new Set(["CLAUDE_CONFIG_DIR"]);
const surroundings = () =>
  Object.fromEntries(Object.entries(process.env).filter(([name]) => KEPT.has(name) || !HIDDEN.test(name))) as NodeJS.ProcessEnv;

interface Ran {
  code: number | null;
  out: string;
}

/** Runs one of the two programs, without a shell. */
function run(plan: Plan, args: string[], options: { input?: string; cwd?: string; signal?: AbortSignal } = {}): Promise<Ran> {
  return new Promise((resolve, reject) => {
    const child = spawn(PROGRAM[plan], args, { cwd: options.cwd, env: surroundings(), signal: options.signal, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let complaints = "";
    child.stdout.setEncoding("utf8").on("data", (s: string) => (out += s));
    child.stderr.setEncoding("utf8").on("data", (s: string) => (complaints = (complaints + s).slice(-2000)));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code && complaints) console.error(PROGRAM[plan], code, complaints);
      resolve({ code, out: out || complaints });
    });
    // It may stop before it has read everything; how it ended says why.
    child.stdin.on("error", () => undefined).end(options.input ?? "");
  });
}

async function stateOf(id: Plan): Promise<PlansState["plans"][number]> {
  try {
    const { code, out } = await run(id, id === "claude" ? ["auth", "status"] : ["login", "status"], { signal: AbortSignal.timeout(10_000) });
    // An API key works as well, but is billed by use, which is what this is here to avoid.
    const signedIn = id === "claude" ? /"loggedIn":\s*true/.test(out) && /"authMethod":\s*"claude\.ai"/.test(out) : code === 0 && /ChatGPT/.test(out);
    return { id, installed: true, signedIn };
  } catch {
    return { id, installed: false, signedIn: false };
  }
}

let known: { at: number; plans: Promise<PlansState["plans"]> } | null = null;
/** Asking takes a moment, so the answer is kept for one. */
function plans(fresh: boolean) {
  if (fresh || !known || Date.now() - known.at > 60_000) known = { at: Date.now(), plans: Promise.all(PLANS.map(stateOf)) };
  return known.plans;
}

export const PLAN_COOKIE = "reelstudio-plan";
const chosen = (request: Request) => PLANS.find((p) => (request.headers.get("cookie") ?? "").split(/;\s*/).includes(`${PLAN_COOKIE}=${p}`));

export async function plansFor(request: Request, fresh = false): Promise<PlansState> {
  if (!isLocal() || !fromHere(request)) return { local: false, using: null, plans: [] };
  const all = await plans(fresh);
  const ready = all.filter((p) => p.signedIn);
  const using = ready.find((p) => p.id === chosen(request)) ?? ready[0];
  return { local: true, using: using?.id ?? null, plans: all };
}

/** Opens that company's own sign-in page in the browser. */
export function signIn(plan: Plan): void {
  known = null;
  void run(plan, plan === "claude" ? ["auth", "login", "--claudeai"] : ["login"], { signal: AbortSignal.timeout(10 * 60_000) })
    .catch((e: unknown) => console.error("sign in", e))
    .finally(() => (known = null));
}

export interface Question {
  system: string;
  user: string;
  /** Data URLs of JPEGs. */
  pictures?: readonly string[];
  schema?: Record<string, unknown>;
  effort?: "low" | "medium";
  /** Writing pictures in motion, which may deserve another model. */
  scene?: boolean;
  search?: boolean;
}
export interface Told {
  text: string;
  /** Pages the search really came back with. */
  pages: Found[];
}

const rows = (out: string): unknown[] =>
  out.split("\n").flatMap((row) => {
    try {
      return row.startsWith("{") ? [JSON.parse(row) as unknown] : [];
    } catch {
      return [];
    }
  });

/** What the program says when it cannot go on, if the person can do something about it. */
function complain(plan: Plan, said: string): never {
  const name = plan === "claude" ? "Claude" : "ChatGPT";
  if (/limit/i.test(said)) {
    const when = /(?:resets?|try again at)\s+(?:at\s+)?([^.·\n]{3,40})/i.exec(said)?.[1]?.trim();
    throw new PlanError(`Your ${name} plan has reached its limit${when ? ` until ${when}` : ""}. Switch plans under My reels, or go on later.`);
  }
  if (/log ?in|logged out|sign(ed)? ?(in|out)|unauthorized|401|authenticat/i.test(said)) {
    known = null;
    throw new PlanError(`${name} signed you out. Sign in again under My reels.`);
  }
  throw new Error(`${PROGRAM[plan]}: ${said.slice(0, 500)}`);
}

const claudeEnd = z.object({ type: z.literal("result"), is_error: z.boolean().optional(), result: z.string().optional(), structured_output: z.unknown().optional() });
const claudeFound = z.object({
  type: z.literal("user"),
  message: z.object({ content: z.array(z.object({ type: z.literal("tool_result"), content: z.unknown() })) }),
});
const links = z.array(z.object({ title: z.string(), url: z.string() }));

export function readClaude(out: string): Told {
  const all = rows(out);
  const end = all.map((r) => claudeEnd.safeParse(r).data).findLast(Boolean);
  if (!end || end.is_error) return complain("claude", end?.result ?? out.slice(-500));
  const text = end.structured_output === undefined ? (end.result ?? "") : JSON.stringify(end.structured_output);
  const pages = all.flatMap((r) => {
    const found = claudeFound.safeParse(r).data;
    return (found?.message.content ?? []).flatMap(({ content }) => {
      const list = typeof content === "string" ? /^Links: (\[.*\])$/m.exec(content)?.[1] : undefined;
      try {
        return list ? links.parse(JSON.parse(list)).map((l) => ({ ...l, title: l.title.slice(0, 200), text: "" })) : [];
      } catch {
        return [];
      }
    });
  });
  // What the answer leans on first; the rest of the results is mostly noise.
  const used = pages.filter((p) => text.includes(p.url));
  return { text, pages: used };
}

async function askClaude(q: Question, cwd: string, signal: AbortSignal): Promise<Told> {
  const content = [
    ...(q.pictures ?? []).map((url) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: url.slice(url.indexOf(",") + 1) } })),
    { type: "text", text: q.user },
  ];
  // The prompt goes through a file: Windows allows no more than 32,000 letters on a command line.
  const system = join(cwd, "system.txt");
  await writeFile(system, q.system);
  const model = (q.scene && process.env.CLAUDE_PLAN_SCENE_MODEL) || process.env.CLAUDE_PLAN_MODEL || "claude-sonnet-5-6";
  const args = [
    "-p", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--permission-prompts", "none",
    "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", model, "--fallback-model", "sonnet", "--effort", q.effort ?? "low",
    "--system-prompt-file", system,
    // Nothing it could do on this computer: no files, no commands.
    "--tools", q.search ? "WebSearch" : "",
    ...(q.search ? ["--allowedTools", "WebSearch"] : []),
    ...(q.schema ? ["--json-schema", JSON.stringify(q.schema)] : []),
  ];
  const { out } = await run("claude", args, { cwd, signal, input: `${JSON.stringify({ type: "user", message: { role: "user", content } })}\n` });
  return readClaude(out);
}

const codexItem = z.object({ type: z.literal("item.completed"), item: z.looseObject({ type: z.string(), text: z.string().optional() }) });
const codexFailed = z.object({ type: z.enum(["error", "turn.failed"]), message: z.string().optional(), error: z.object({ message: z.string() }).optional() });

export function readCodex(out: string): Told {
  const all = rows(out);
  const items = all.flatMap((r) => codexItem.safeParse(r).data?.item ?? []);
  const text = items.findLast((i) => i.type === "agent_message")?.text;
  if (!text) {
    const failed = all.map((r) => codexFailed.safeParse(r).data).findLast(Boolean);
    return complain("chatgpt", failed?.error?.message ?? failed?.message ?? out.slice(-500));
  }
  // Only what the search tool itself names; a link in the answer alone could be made up.
  const seen = JSON.stringify(items.filter((i) => i.type !== "agent_message" && i.type !== "reasoning")).match(/https?:\/\/[^\s"\\)]+/g) ?? [];
  const pages = [...new Set(seen)].filter((url) => URL.canParse(url) && text.includes(url)).map((url) => ({ url, title: new URL(url).hostname, text: "" }));
  return { text, pages };
}

async function askCodex(q: Question, cwd: string, signal: AbortSignal): Promise<Told> {
  const args = [
    "exec", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "--color", "never",
    "-s", "read-only", "-c", 'approval_policy="never"', "-c", `model_reasoning_effort="${q.effort ?? "low"}"`, "-c", `web_search="${q.search ? "live" : "disabled"}"`,
    // Nothing it could do on this computer: no commands, apps or browser.
    ...["shell_tool", "unified_exec", "apps", "plugins", "hooks", "browser_use", "browser_use_external", "in_app_browser", "image_generation", "view_image"].flatMap((f) => ["--disable", f]),
  ];
  const model = process.env.CHATGPT_PLAN_MODEL;
  if (model) args.push("-m", model);
  if (q.schema) {
    const file = join(cwd, "schema.json");
    await writeFile(file, JSON.stringify(q.schema));
    args.push("--output-schema", file);
  }
  for (const [i, url] of (q.pictures ?? []).entries()) {
    const file = join(cwd, `picture-${i}.jpg`);
    await writeFile(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    args.push("-i", file);
  }
  args.push("-");
  const { out } = await run("chatgpt", args, { cwd, signal, input: `${q.system}\n\n${q.user}` });
  return readCodex(out);
}

/** Asks in an empty folder of its own, so there is nothing around to read. */
export async function askPlan(plan: Plan, question: Question, signal: AbortSignal): Promise<Told> {
  const cwd = await mkdtemp(join(tmpdir(), "reelstudio-"));
  try {
    return await (plan === "claude" ? askClaude : askCodex)(question, cwd, signal);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
