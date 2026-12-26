import { z } from "zod";
import { GRAPHICS, TONES, TRANSITIONS, VOICES } from "./types";

const line = z.string().trim().min(1).max(600);
const tone = z.enum(TONES);

/** One flat shape for every kind: models fill it in reliably, and the schema needs no unions. */
const graphic = z.object({
  kind: z.enum(["none", ...GRAPHICS]),
  title: z.string(),
  items: z.array(z.object({ text: z.string(), value: z.number() })),
  prefix: z.string(),
  suffix: z.string(),
});

/** Shared by the API route and the client, so the two cannot drift apart. */
export const aiRequest = z.discriminatedUnion("task", [
  /** A whole reel from an idea, or for a script that is already written. */
  z.object({
    task: z.literal("reel"),
    idea: z.string().trim().max(4000),
    tone,
    script: z.array(line).max(20),
  }).refine((r) => r.script.length > 0 || r.idea.length >= 3),
  z.object({
    task: z.literal("graphic"),
    line,
    wish: z.string().trim().min(2).max(400),
    now: graphic,
  }),
  z.object({
    task: z.literal("rewrite"),
    line,
    how: z.enum(["shorter", "punchier", "plainer"]),
    script: z.array(z.string().max(600)).max(20),
    tone,
  }),
  z.object({ task: z.literal("post"), script: z.array(z.string().max(600)).min(1).max(20), tone }),
  z.object({ task: z.literal("voice"), line, by: z.enum(VOICES) }),
  /** Only draws what this server suggested: `sig` proves it. */
  z.object({ task: z.literal("picture"), prompt: z.string().min(1).max(1000), sig: z.string().max(100) }),
]);
export type AiRequest = z.infer<typeof aiRequest>;

export const ACCENT_NAMES = ["yellow", "green", "blue", "pink"] as const;

const shot = z.object({
  line: z.string().min(1),
  direction: z.string(),
  graphic,
  emphasis: z.array(z.string()),
  picture: z.string(),
  transition: z.enum(TRANSITIONS),
});
const reel = z.object({
  title: z.string(),
  accent: z.enum(ACCENT_NAMES),
  shots: z.array(shot).min(1).max(20),
  post: z.string(),
});

/** What the writing model is asked to return. */
export const written = {
  reel,
  graphic: z.object({ graphic, emphasis: z.array(z.string()) }),
  rewrite: z.object({ line: z.string().min(1) }),
  post: z.object({ text: z.string().min(1) }),
} as const;
export type WritingTask = keyof typeof written;

/** What the browser gets back. */
export const aiResults = {
  ...written,
  reel: reel.extend({
    shots: z.array(shot.extend({ picture: z.object({ prompt: z.string(), sig: z.string() }).nullable() })),
  }),
  voice: z.object({
    audio: z.string().min(1),
    type: z.string(),
    words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })),
  }),
  picture: z.object({ image: z.string().min(1), type: z.string() }),
} as const;

export type AiResult<T extends AiRequest["task"]> = z.infer<(typeof aiResults)[T]>;
