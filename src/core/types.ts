import type { Opening, SeenHook } from "./hooks";

export const TONES = ["direct", "story", "teach", "provoke", "chatty", "rally"] as const;
export type Tone = (typeof TONES)[number];

export const STEPS = ["write", "shoot", "cut", "finish"] as const;
export type Step = (typeof STEPS)[number];

export interface Word {
  text: string;
  /** Seconds, relative to the start of the source clip (not the reel). */
  start: number;
  end: number;
}

/** heard: from the audio. estimated: spread over detected speech. edited: corrected by hand. */
export type CaptionSource = "heard" | "estimated" | "edited";

export interface Captions {
  words: Word[];
  source: CaptionSource;
  /** The script line these were aligned against. */
  line: string;
}

export const GRAPHICS = ["words", "number", "list", "versus", "chart", "flow"] as const;
export type GraphicKind = (typeof GRAPHICS)[number];

/** A simple motion graphic as data, drawn by `graphics.ts`. What a shot falls back on when it has no written scene. */
export interface Graphic {
  kind: GraphicKind;
  title: string;
  /** What each part says. `value` counts for numbers and charts only. */
  items: { text: string; value: number }[];
  /** Around the values, such as "$" and "%". */
  prefix: string;
  suffix: string;
}

export const TRANSITIONS = ["cut", "whip", "zoom", "wipe", "fade"] as const;
export type Transition = (typeof TRANSITIONS)[number];

/**
 * How a take and its animation share the frame. over: drawn around the person. below, above: half the frame
 * each, named for where the animation is. behind: the person cut out in front of it. corner: the person small
 * in a corner of it. full: the take alone.
 */
export const LAYOUTS = ["full", "over", "below", "above", "behind", "corner"] as const;
export type Layout = (typeof LAYOUTS)[number];

/**
 * How the person and the animation share the whole reel, chosen once the script is approved. top, bottom: where
 * the person is. light: the animation only points things out. none: no animation. motion: nobody is filmed.
 */
export const RECIPES = ["mix", "top", "bottom", "light", "none", "motion"] as const;
export type Recipe = (typeof RECIPES)[number];

/** How animations are drawn. auto leaves it to the director. */
export const MOTIONS = ["auto", "news", "essay", "collage", "docu", "poster", "type", "screens", "paper", "sketch", "story"] as const;
export type Motion = (typeof MOTIONS)[number];

export const HAIRS = ["short", "long", "bun", "curly", "cap", "scarf", "bald"] as const;
/** The drawn character animations follow, in the terms of `person` in public/stage.js. */
export interface Hero {
  name: string;
  note: string;
  hair: (typeof HAIRS)[number];
  /** 0 to 4. */
  skin: number;
  /** #rrggbb */
  top: string;
  hairColor: string;
  glasses: boolean;
  beard: boolean;
}

export const BEDS = ["soft", "full", "none"] as const;
export type Bed = (typeof BEDS)[number];

/** What the person chose about the look and sound, before anything was planned. */
export interface Setup {
  recipe: Recipe;
  motion: Motion;
  hero: Hero | null;
  /** The characters there were to choose from. */
  heroes?: Hero[];
  /** Music under the voice. */
  bed: Bed;
  /** Without a camera: whether they read the lines themselves. */
  reader: "app" | "me";
  /** They went through it, so it is not asked again. */
  done: boolean;
}

/** Composed on the device, in synth.ts. */
export const COMPOSED = ["whoosh", "pop", "boom", "ding", "tick", "riser", "paper", "shutter"] as const;
/** Recordings of the real thing, in public/sounds. */
export const RECORDED = ["cash", "coins", "typing", "clock", "door", "applause", "heartbeat", "horn", "thunder"] as const;
export const SOUNDS = [...COMPOSED, ...RECORDED] as const;
export type SoundKind = (typeof SOUNDS)[number];

/** Photographs one scene can choose from. Their names have one digit. */
export const MOST_PHOTOS = 9;

/** A real photograph to look for: what it is of, and whether it is wanted cut out of its background. */
export interface PhotoWish {
  find: string;
  cut: boolean;
  /** It is of a real person the line names, so it is only ever shown as it is. */
  person?: boolean;
}

/** A scene written as code by the model. It only ever runs on the sandboxed stage, see `stage.ts`. */
export interface Art {
  code: string;
  /** Sounds under words of the line; an empty word is the start of the shot. */
  sounds: { word: string; kind: SoundKind }[];
  /** The scene shows every spoken word itself, so captions would repeat it. */
  speaks: boolean;
  /** What it was written for. When these change it no longer fits. */
  line: string;
  layout: Layout | "scene";
  /** The photographs in it, under the names the code calls them by. */
  photos?: { name: string; clipId: string; what: string; credit?: string; person?: boolean }[];
}

export const LETTERINGS = ["condensed", "round", "serif"] as const;
export type Lettering = (typeof LETTERINGS)[number];

/** The art direction every scene of a reel shares. Colours are #rrggbb. */
export interface Look {
  /** What ties the scenes together: the recurring picture, texture or gesture. */
  motif: string;
  bg: string;
  alt: string;
  ink: string;
  pop: string;
  /** The style the director settled on when the person left it to them. */
  style?: Motion;
}

export const MOODS = ["drive", "bright", "calm", "tense", "lofi"] as const;
export type Mood = (typeof MOODS)[number];

export const ENERGIES = ["low", "mid", "high", "stop"] as const;
export type Energy = (typeof ENERGIES)[number];

/** Music under the voice: played by the app itself, or a file (made for the reel, or the person's own). */
export interface Music {
  mood: Mood;
  bpm: number;
  /** What to ask a music model for. */
  prompt: string;
  clipId: string | null;
  /** 0 is silent, 1 is as loud as it gets under a voice. */
  volume: number;
  /** Files brought in or made for this reel, whether one plays now or not. */
  tracks?: string[];
  off?: boolean;
  /** A song from Instagram, added by Instagram when the reel is posted. It is never in the file. */
  song?: { id: string; title: string; artist: string } | null;
}

/** hinglish: Hindi as people type it, in Latin letters and mixed with English. */
export const SPOKEN = ["en", "hinglish", "hi"] as const;
export type Spoken = (typeof SPOKEN)[number];

export const VOICES = ["sarah", "george", "jessica", "brian"] as const;
export type VoiceName = (typeof VOICES)[number];

/** `mine` is the copy ElevenLabs made of the person's own voice. */
export type MadeVoice = VoiceName | "mine";

export interface Voice {
  clipId: string;
  words: Word[];
  /** What was read out, and by whom. The line may have changed since. */
  line: string;
  /** `me`: recorded by the person, so nothing the app makes may replace it unasked. */
  by: MadeVoice | "me";
  /** Seconds into the file, when there is silence around the voice. */
  start?: number;
  end?: number;
}

/** Who fills a shot: the person on camera, something of theirs on screen, or a motion graphic. */
export const ROLES = ["camera", "asset", "graphic"] as const;
export type Role = (typeof ROLES)[number];

export const ANGLES = ["close", "waist", "full", "side", "shoulder", "above", "detail", "walk"] as const;
export type Angle = (typeof ANGLES)[number];

export interface Source {
  title: string;
  url: string;
}

export interface Shot {
  id: string;
  /** What is said on camera. */
  line: string;
  /** How to film it. */
  direction: string;
  clipId: string | null;
  /** Seconds into the clip. */
  trimStart: number;
  trimEnd: number;
  framing: "fill" | "fit";
  /** 0 = left/top, 1 = right/bottom; which part survives the crop. */
  focus: number;
  /** Shown as a full-screen text card when there is no clip. */
  card: boolean;
  captions: Captions | null;
  /*
   * What the app made for this shot. Without a clip these are the scene itself; with one,
   * the graphic sits over the footage. Missing on older reels.
   */
  graphic?: Graphic | null;
  voice?: Voice | null;
  picture?: string | null;
  /** What to draw, signed by the server that wrote it. */
  pictureIdea?: { prompt: string; sig: string } | null;
  /** Words worth stressing in the captions. */
  emphasis?: string[];
  /** How this shot arrives. */
  transition?: Transition;
  /** Over a clip: hear the made voice instead of the clip's own sound. */
  voiceOver?: boolean;
  /** Set when the script is approved. Older reels, and scripts filmed without a plan, have none. */
  role?: Role;
  angle?: Angle;
  /** Which of `Brief.assets` this shot shows. */
  asset?: string;
  /** The line as it was when this shot was planned. A changed line needs approving again. */
  planned?: string;
  /** Where facts came from that the person did not give. */
  sources?: Source[];
  layout?: Layout;
  /** What the director wants to see, for whoever writes the scene. */
  visual?: string;
  /** Photographs the director wants in it. */
  photos?: PhotoWish[];
  /** How the reel begins. Only the first shot has one. */
  opening?: Opening;
  art?: Art | null;
  /** How big the music is here. stop leaves the voice alone for a moment. */
  energy?: Energy;
  /** What the director said about a take, and how many takes of this line were looked at. */
  coached?: { clipId: string; takes: number; score: number; verdict: "keep" | "again"; good: string; fix: string };
}

export interface Question {
  text: string;
  options: string[];
  answer: string;
}

/** Something of the person's own to show, such as a screenshot of their app. */
export interface Asset {
  id: string;
  name: string;
  why: string;
  clipId: string | null;
  /** A video with speech in it is heard as it is; anything else gets the person's voice over it. */
  speaks?: boolean;
}

export interface Message {
  from: "you" | "app";
  text: string;
}

/** The five beats every reel is built from, in this order. */
export const BEATS = ["hook", "trigger", "outcome", "result", "action"] as const;
export type BeatPart = (typeof BEATS)[number];
export interface Beat {
  part: BeatPart;
  /** What happens in it. Not yet the words that are said. */
  what: string;
  /** A detail only the person has, asked for as a question, and what they said. */
  missing: string;
  answer: string;
}
export interface Outline {
  angle: string;
  format: string;
  beats: Beat[];
}

/** A first line to pick, with its first picture. */
export interface Hook {
  line: string;
  why: string;
  seen: SeenHook;
  see: string;
}

/** Where they are in Write. */
export type Writing = "idea" | "questions" | "outline" | "hook" | "script";

/** What the person told us before and while writing. */
export interface Brief {
  /** The idea these questions were about. */
  about: string;
  questions: Question[];
  assets: Asset[];
  /** How many of the questions and requests they have been through. */
  at: number;
  chat: Message[];
  /** Missing on older reels: `writingAt` in project.ts works it out. */
  view?: Writing;
  outline?: Outline;
  /** Hooks on offer, what they were written for, and the one that was picked. */
  hooks?: { made: string; offers: Hook[]; picked: string };
}

export const CAPTION_LOOKS = ["marker", "mixed", "block", "plain"] as const;
export type CaptionLook = (typeof CAPTION_LOOKS)[number];

export interface Style {
  captionsOn: boolean;
  look: CaptionLook;
  accent: string;
  /** Vertical centre of captions, as a fraction of frame height. */
  captionY: number;
  captionScale: number;
  punchIn: boolean;
  lettering?: Lettering;
}

export const COVER_LAYOUTS = ["bottom", "top", "split"] as const;
export type CoverLayout = (typeof COVER_LAYOUTS)[number];

export interface Cover {
  shotId: string | null;
  /** Seconds into the clip. */
  time: number;
  /** Null until the person writes one; the opening line stands in. */
  title: string | null;
  layout: CoverLayout;
}

export interface Project {
  id: string;
  createdAt: number;
  updatedAt: number;
  step: Step;
  idea: string;
  tone: Tone;
  /** What is spoken and written: ISO 639-1, or "hinglish". */
  language: string;
  shots: Shot[];
  style: Style;
  cover: Cover;
  /** Null until the person writes some; the script stands in. */
  postText: string | null;
  /** Who reads what the person does not say themselves. */
  voice?: MadeVoice;
  /** Nobody is filmed: every shot is made. */
  faceless?: boolean;
  /** This reel announces something they made. */
  launch?: boolean;
  setup?: Setup;
  look?: Look;
  music?: Music | null;
  brief?: Brief;
  /** Steps completed at least once; each earned its sticker. Missing on older reels. */
  wins?: Step[];
  /** Shots played back in Cut, by id. */
  checked?: string[];
}

/** Stored media: footage, a voice or a picture. */
export interface Clip {
  id: string;
  kind?: "video" | "voice" | "picture" | "music";
  projectId: string;
  blob: Blob;
  name: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  poster: Blob | null;
}

export const FPS = 30;
export const FRAME_W = 1080;
export const FRAME_H = 1920;
export const SAMPLE_RATE = 48000;
/** Instagram Reels accepts up to three minutes. */
export const MAX_REEL_SECONDS = 180;
