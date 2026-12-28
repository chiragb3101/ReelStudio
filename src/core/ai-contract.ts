import { z } from "zod";
import { SEEN_IDS } from "./hooks";
import { ANGLES, BEATS, CAPTION_LOOKS, ENERGIES, GRAPHICS, HAIRS, LAYOUTS, LETTERINGS, MOODS, MOST_PHOTOS, MOTIONS, RECIPES, ROLES, SOUNDS, TONES, TRANSITIONS, VOICES } from "./types";

const line = z.string().trim().min(1).max(600);
const tone = z.enum(TONES);
const idea = z.string().trim().max(4000);
const id = z.string().min(1).max(60);
/** ISO 639-1 or "hinglish". */
const lang = z.string().regex(/^[a-z]{2,8}$/).default("en");
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
/** A small JPEG, as the browser makes them. */
/** Letters a still may have as a data URL. */
export const MOST_STILL = 260_000;
const still = z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(MOST_STILL);

/** What the person told the app about themselves. */
const about = z.string().trim().max(1500).default("");
const hero = z.object({
  name: z.string().trim().min(1).max(40), note: z.string().trim().max(120), hair: z.enum(HAIRS), skin: z.number().int().min(0).max(4),
  top: hex, hairColor: hex, glasses: z.boolean(), beard: z.boolean(),
});

/** Everything needed to write one scene as code, and to improve it. */
const scene = z.object({
  task: z.literal("scene"),
  line,
  lang,
  visual: z.string().max(1200),
  layout: z.enum(["scene", ...LAYOUTS]),
  /** It may only point things out, and has to come and go. */
  light: z.boolean().default(false),
  motion: z.enum(MOTIONS).default("auto"),
  look: z.object({ motif: z.string().max(400), bg: hex, alt: hex, ink: hex, pop: hex, accent: hex, lettering: z.enum(LETTERINGS) }),
  seconds: z.number().min(0.3).max(60),
  words: z.array(z.object({ text: z.string().max(60), start: z.number(), end: z.number() })).max(120),
  /** What the shots around it show, so the scene belongs with them. */
  before: z.string().max(600),
  after: z.string().max(600),
  /** What pic1 is, when the person gave something to show. */
  picture: z.string().max(300),
  pictureSize: z.string().max(40),
  /** Photographs that were found for it, by name, and one sheet that shows them. */
  photos: z.array(z.object({ name: z.string().regex(/^photo\d$/), what: z.string().max(80), cut: z.boolean(), person: z.boolean().default(false) })).max(MOST_PHOTOS).default([]),
  sheet: still.optional(),
  /** The pages its facts come from. */
  sources: z.array(z.object({ title: z.string().max(140), site: z.string().max(120) })).max(6).default([]),
  first: z.boolean(),
  /** What its first frame shows, for the first shot. */
  seen: z.enum(SEEN_IDS).optional(),
  last: z.boolean(),
  /** The scene as it is now, when it is to be changed. */
  now: z.string().max(24_000),
  ask: z.string().max(600),
  error: z.string().max(600),
  /** Frames of `now`, to look at. */
  frames: z.array(still).max(5),
});
const source = z.object({ title: z.string().max(300), url: z.url({ protocol: /^https?$/ }).max(1000) });

/** One flat shape for every kind: models fill it in reliably, and the schema needs no unions. */
const graphic = z.object({
  kind: z.enum(["none", ...GRAPHICS]),
  title: z.string(),
  items: z.array(z.object({ text: z.string(), value: z.number() })),
  prefix: z.string(),
  suffix: z.string(),
});

const beats = z.array(z.object({ part: z.enum(BEATS), what: z.string().max(1200), missing: z.string().max(300), answer: z.string().max(1000).default("") })).length(BEATS.length);
const outline = z.object({ angle: z.string().max(400), format: z.string().max(40), beats });
const answers = z.array(z.object({ question: z.string().max(300), answer: z.string().max(1000) })).max(6);
const chat = z.array(z.object({ from: z.enum(["you", "app"]), text: z.string().max(1000) })).max(8);

const assets = z.array(z.object({ id, name: z.string().max(200), have: z.boolean() })).max(12);

/** Shared by the API route and the client, so the two cannot drift apart. */
export const aiRequest = z.discriminatedUnion("task", [
  /** What to ask the person before writing, and what of theirs to show. */
  z.object({ task: z.literal("questions"), idea: idea.min(3), tone, lang, about, launch: z.boolean().default(false) }),
  /** What happens in the video, beat by beat. With `now`, that one changed the way `ask` says. */
  z.object({
    task: z.literal("outline"), idea: idea.min(3), tone, lang, faceless: z.boolean().default(false), about, launch: z.boolean().default(false), answers, assets,
    now: outline.nullable().default(null), ask: z.string().trim().max(1000).default(""), chat: chat.default([]),
  }),
  /** The chat once there is something to film or cut. */
  z.object({
    task: z.literal("direct"), lang, step: z.enum(["shoot", "cut", "finish"]), ask: z.string().trim().min(2).max(1000), chat,
    /** The shot they are looking at, from 1. */
    at: z.number().int().min(1).max(40),
    shots: z.array(z.object({ line: z.string().max(600), kind: z.string().max(80), layout: z.string().max(20), visual: z.string().max(400) })).min(1).max(40),
    setup: z.string().max(600),
  }),
  /** A first draft when there are no lines yet, a new version of them when there are. */
  z
    .object({
      task: z.literal("script"),
      idea,
      tone,
      lang,
      /** Nobody is filmed, so no line may need the person in the picture. */
      faceless: z.boolean().default(false),
      about,
      /** It announces something they made. */
      launch: z.boolean().default(false),
      answers,
      assets,
      outline: outline.nullable().default(null),
      /** The first line they picked. It is not the writer's to change. */
      hook: z.object({ line, see: z.string().max(300) }).nullable().default(null),
      lines: z.array(z.object({ line, sources: z.array(source).max(6) })).max(20),
      ask: z.string().trim().max(1000),
      chat,
    })
    .refine((r) => (r.lines.length ? r.ask.length > 1 : r.idea.length > 2)),
  /** How an approved script gets filmed and edited. */
  z.object({
    task: z.literal("plan"), idea, tone, lang, faceless: z.boolean().default(false), script: z.array(line).min(1).max(20), assets,
    recipe: z.enum(RECIPES).default("mix"), motion: z.enum(MOTIONS).default("auto"), hero: hero.nullable().default(null),
    /** The opening they picked together with its line. */
    opening: z.object({ seen: z.enum(SEEN_IDS), see: z.string().max(300) }).nullable().default(null),
  }),
  /** Characters the animations could follow. */
  z.object({ task: z.literal("heroes"), idea, tone, lang, script: z.array(line).min(1).max(20) }),
  scene,
  /** A director looking at one take. */
  z.object({
    task: z.literal("coach"),
    line,
    lang,
    direction: z.string().max(600),
    angle: z.enum(ANGLES),
    first: z.boolean(),
    /** Which take of this line it is, and what was said about the one before. */
    take: z.number().int().min(1).max(99).default(1),
    before: z.string().max(300).default(""),
    seconds: z.number().min(0).max(900),
    /** What was heard, and what the app measured. */
    heard: z.string().max(1500),
    facts: z.array(z.string().max(200)).max(8),
    frames: z.array(still).min(1).max(4),
  }),
  /** An editor watching the finished cut. */
  z.object({
    task: z.literal("review"),
    lang,
    shots: z
      .array(z.object({ line: z.string().max(600), kind: z.string().max(60), seconds: z.number(), visual: z.string().max(1200) }))
      .min(1)
      .max(20),
    seconds: z.number(),
    music: z.boolean(),
    frames: z.array(still).min(1).max(6),
  }),
  z.object({ task: z.literal("music"), prompt: z.string().trim().min(3).max(600), bpm: z.number().min(50).max(180), seconds: z.number().min(3).max(200) }),
  z.object({
    task: z.literal("rewrite"),
    line,
    how: z.enum(["shorter", "punchier", "plainer"]),
    script: z.array(z.string().max(600)).max(20),
    tone,
    lang,
  }),
  /** Ways to begin, from the outline or for a script there is, and other ways to end. */
  z.object({ task: z.literal("openings"), part: z.enum(["opening", "ending"]).default("opening"), faceless: z.boolean().default(false), idea, tone, lang, about, script: z.array(line).max(20), outline: outline.nullable().default(null), ask: z.string().trim().max(1000).default("") }),
  z.object({ task: z.literal("post"), script: z.array(z.string().max(600)).min(1).max(20), tone, lang, about }),
  z.object({ task: z.literal("voice"), line, by: z.enum(VOICES), lang }),
  /** Only reads in a voice this server copied: `sig` proves it. */
  z.object({ task: z.literal("speak"), line, lang, id: z.string().min(1).max(100), sig: z.string().max(100) }),
  /** Only draws what this server suggested: `sig` proves it. */
  z.object({ task: z.literal("picture"), prompt: z.string().min(1).max(1000), sig: z.string().max(100) }),
]);
export type AiRequest = z.infer<typeof aiRequest>;
export const heroShape = hero;
/** What a caller has to give; what has a default may be left out. */
export type AiAsk = z.input<typeof aiRequest>;
export type SceneRequest = z.infer<typeof scene>;

export const ACCENT_NAMES = ["yellow", "amber", "green", "blue", "pink"] as const;

const planned = z.object({
  role: z.enum(ROLES),
  angle: z.enum(ANGLES),
  direction: z.string(),
  asset: z.string(),
  graphic,
  emphasis: z.array(z.string()),
  picture: z.string(),
  transition: z.enum(TRANSITIONS),
  layout: z.enum(LAYOUTS),
  visual: z.string(),
  energy: z.enum(ENERGIES),
  photos: z.array(z.object({ find: z.string(), cut: z.boolean(), person: z.boolean().default(false) })).default([]),
});
const plan = z.object({
  title: z.string(),
  look: z.object({ motif: z.string(), bg: z.string(), alt: z.string(), ink: z.string(), pop: z.string(), lettering: z.enum(LETTERINGS), style: z.enum(MOTIONS).default("auto") }),
  music: z.object({ mood: z.enum(MOODS), prompt: z.string() }),
  accent: z.enum(ACCENT_NAMES),
  /** How the first shot begins. */
  opening: z.object({ seen: z.enum(SEEN_IDS), see: z.string(), sound: z.enum(["", ...SOUNDS]) }).default({ seen: "result", see: "", sound: "" }),
  shots: z.array(planned).min(1).max(20),
  post: z.string(),
});

/** Everything the chat may change by itself. */
export const CHANGES = ["line", "scene", "layout", "angle", "direction", "move", "delete", "captions", "accent", "lettering", "music", "cover", "post"] as const;
export type Change = { change: (typeof CHANGES)[number]; shot: number; value: string };
/** What some of them can become, for the model to choose from. */
export const CHOICES = { layout: LAYOUTS, angle: ANGLES, captions: ["on", "off", ...CAPTION_LOOKS], accent: ACCENT_NAMES, lettering: LETTERINGS, music: ["off", "softer", "louder", ...MOODS] } as const;

/** What the writing model is asked to return. */
export const written = {
  questions: z.object({
    questions: z.array(z.object({ text: z.string().min(1), options: z.array(z.string()) })),
    assets: z.array(z.object({ name: z.string().min(1), why: z.string() })),
  }),
  outline: z.object({
    angle: z.string(),
    /** Which way of telling it, see `src/core/formats.ts`. */
    format: z.string().default(""),
    beats: z.array(z.object({ part: z.enum(BEATS), what: z.string(), missing: z.string() })),
    reply: z.string(),
  }),
  direct: z.object({
    reply: z.string(),
    /** `shot` counts from 1, and is 0 for the whole reel. `value` is what it becomes. */
    changes: z.array(z.object({ change: z.enum(CHANGES), shot: z.number(), value: z.string() })),
  }),
  script: z.object({
    reply: z.string(),
    /** `sources` are numbers from the list the server gives, so a link cannot be made up. */
    lines: z.array(z.object({ line: z.string().min(1), sources: z.array(z.number()) })).min(1),
  }),
  /** What is written before the editor sees it. The order matters: the lines are built from what comes first. */
  draft: z.object({
    endings: z.array(z.object({ way: z.string(), line: z.string() })),
    lines: z.array(z.object({ line: z.string().min(1), sources: z.array(z.number()) })).min(1),
    reply: z.string(),
  }),
  plan,
  heroes: z.object({
    heroes: z.array(z.object({ name: z.string(), note: z.string(), hair: z.enum(HAIRS), skin: z.number(), top: z.string(), hairColor: z.string(), glasses: z.boolean(), beard: z.boolean() })).min(1),
  }),
  rewrite: z.object({ line: z.string().min(1) }),
  openings: z.object({ openings: z.array(z.object({ line: z.string().min(1), why: z.string(), seen: z.enum(SEEN_IDS).default("result"), see: z.string().default("") })).min(1) }),
  post: z.object({ text: z.string().min(1) }),
  scene: z.object({
    /** The whole scene, or empty when `edits` say enough or nothing needs changing. */
    code: z.string(),
    edits: z.array(z.object({ find: z.string(), replace: z.string() })),
    sounds: z.array(z.object({ word: z.string(), kind: z.enum(SOUNDS) })),
    speaks: z.boolean(),
  }),
  coach: z.object({ score: z.number(), verdict: z.enum(["keep", "again"]), good: z.string(), fix: z.string() }),
  review: z.object({
    verdict: z.string(),
    /** `shot` counts from 1. `ask` is what to tell whoever fixes it. */
    notes: z.array(z.object({ shot: z.number(), problem: z.string(), fix: z.enum(["scene", "line", "retake", "none"]), ask: z.string() })),
  }),
} as const;
export type WritingTask = keyof typeof written;

const said = z.object({
  audio: z.string().min(1),
  type: z.string(),
  words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })),
});

/** Takes of one line after which the director stops asking for another. */
export const MAX_TAKES = 3;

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
  heroes: z.object({ heroes: z.array(hero).min(1) }),
  scene: z.object({ code: z.string(), sounds: written.scene.shape.sounds, speaks: z.boolean() }),
  music: z.object({ audio: z.string().min(1), type: z.string() }),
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
