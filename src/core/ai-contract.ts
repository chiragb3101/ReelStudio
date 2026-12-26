import { z } from "zod";
import { ANGLES, GRAPHICS, ROLES, TONES, TRANSITIONS, VOICES } from "./types";

const line = z.string().trim().min(1).max(600);
const tone = z.enum(TONES);
const idea = z.string().trim().max(4000);
const id = z.string().min(1).max(60);
const source = z.object({ title: z.string().max(300), url: z.url({ protocol: /^https?$/ }).max(1000) });

/** One flat shape for every kind: models fill it in reliably, and the schema needs no unions. */
const graphic = z.object({
  kind: z.enum(["none", ...GRAPHICS]),
  title: z.string(),
  items: z.array(z.object({ text: z.string(), value: z.number() })),
  prefix: z.string(),
  suffix: z.string(),
});

const assets = z.array(z.object({ id, name: z.string().max(200), have: z.boolean() })).max(12);

/** Shared by the API route and the client, so the two cannot drift apart. */
export const aiRequest = z.discriminatedUnion("task", [
  /** What to ask the person before writing, and what of theirs to show. */
  z.object({ task: z.literal("questions"), idea: idea.min(3), tone }),
  /** A first draft when there are no lines yet, a new version of them when there are. */
  z
    .object({
      task: z.literal("script"),
      idea,
      tone,
      answers: z.array(z.object({ question: z.string().max(300), answer: z.string().max(1000) })).max(6),
      assets,
      lines: z.array(z.object({ line, sources: z.array(source).max(6) })).max(20),
      ask: z.string().trim().max(1000),
      chat: z.array(z.object({ from: z.enum(["you", "app"]), text: z.string().max(1000) })).max(8),
    })
    .refine((r) => (r.lines.length ? r.ask.length > 1 : r.idea.length > 2)),
  /** How an approved script gets filmed and edited. */
  z.object({ task: z.literal("plan"), idea, tone, script: z.array(line).min(1).max(20), assets }),
  z.object({ task: z.literal("graphic"), line, wish: z.string().trim().min(2).max(400), now: graphic }),
  z.object({
    task: z.literal("rewrite"),
    line,
    how: z.enum(["shorter", "punchier", "plainer"]),
    script: z.array(z.string().max(600)).max(20),
    tone,
  }),
  /** Other ways to begin, for the person to choose from. */
  z.object({ task: z.literal("openings"), idea, tone, script: z.array(line).min(1).max(20) }),
  z.object({ task: z.literal("post"), script: z.array(z.string().max(600)).min(1).max(20), tone }),
  z.object({ task: z.literal("voice"), line, by: z.enum(VOICES) }),
  /** Only reads in a voice this server copied: `sig` proves it. */
  z.object({ task: z.literal("speak"), line, id: z.string().min(1).max(100), sig: z.string().max(100) }),
  /** Only draws what this server suggested: `sig` proves it. */
  z.object({ task: z.literal("picture"), prompt: z.string().min(1).max(1000), sig: z.string().max(100) }),
]);
export type AiRequest = z.infer<typeof aiRequest>;

export const ACCENT_NAMES = ["yellow", "green", "blue", "pink"] as const;

const planned = z.object({
  role: z.enum(ROLES),
  angle: z.enum(ANGLES),
  direction: z.string(),
  asset: z.string(),
  graphic,
  emphasis: z.array(z.string()),
  picture: z.string(),
  transition: z.enum(TRANSITIONS),
});
const plan = z.object({
  title: z.string(),
  accent: z.enum(ACCENT_NAMES),
  shots: z.array(planned).min(1).max(20),
  post: z.string(),
});

/** What the writing model is asked to return. */
export const written = {
  questions: z.object({
    questions: z.array(z.object({ text: z.string().min(1), options: z.array(z.string()) })),
    assets: z.array(z.object({ name: z.string().min(1), why: z.string() })),
  }),
  script: z.object({
    reply: z.string(),
    /** `sources` are numbers from the list the server gives, so a link cannot be made up. */
    lines: z.array(z.object({ line: z.string().min(1), sources: z.array(z.number()) })).min(1),
  }),
  plan,
  graphic: z.object({ graphic, emphasis: z.array(z.string()) }),
  rewrite: z.object({ line: z.string().min(1) }),
  openings: z.object({ openings: z.array(z.object({ line: z.string().min(1), why: z.string() })).min(1) }),
  post: z.object({ text: z.string().min(1) }),
} as const;
export type WritingTask = keyof typeof written;

const said = z.object({
  audio: z.string().min(1),
  type: z.string(),
  words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })),
});

/** What the browser gets back. */
export const aiResults = {
  ...written,
  script: z.object({
    reply: z.string(),
    lines: z.array(z.object({ line: z.string().min(1), sources: z.array(source) })).min(1),
  }),
  plan: plan.extend({
    shots: z.array(planned.extend({ picture: z.object({ prompt: z.string(), sig: z.string() }).nullable() })),
  }),
  voice: said,
  speak: said,
  picture: z.object({ image: z.string().min(1), type: z.string() }),
} as const;

export type AiResult<T extends AiRequest["task"]> = z.infer<(typeof aiResults)[T]>;

/** Words to read out, proving that whoever is recorded is there and agrees. */
export const challenge = z.object({ words: z.string().min(1).max(200), until: z.number(), sig: z.string().max(100) });
export type Challenge = z.infer<typeof challenge>;
export const copiedVoice = z.object({ id: z.string().min(1), sig: z.string().min(1) });
export type CopiedVoice = z.infer<typeof copiedVoice>;

export const CONSENT = "This is my own voice, and I agree to ReelStudio making a copy of it.";
/** Read out after the consent, so there is enough of the voice to copy. */
export const PASSAGE =
  "I talk to people every day, and most of what I say comes out without a plan. Some days I am quick and certain. Other days I slow down, take a breath, and look for the right word. This is how I sound when I explain something I care about. I start with the simple part, I give an example, and then I get to the point. If it matters, I say it twice. If it is funny, you can usually hear that too. That is my voice, and now you know it.";
