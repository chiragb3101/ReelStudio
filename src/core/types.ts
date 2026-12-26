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
}

export const CAPTION_LOOKS = ["marker", "block", "plain"] as const;
export type CaptionLook = (typeof CAPTION_LOOKS)[number];

export interface Style {
  captionsOn: boolean;
  look: CaptionLook;
  accent: string;
  /** Vertical centre of captions, as a fraction of frame height. */
  captionY: number;
  captionScale: number;
  punchIn: boolean;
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
  /** Spoken language, ISO 639-1; used when listening for captions. */
  language: string;
  shots: Shot[];
  style: Style;
  cover: Cover;
  /** Null until the person writes some; the script stands in. */
  postText: string | null;
  /** Steps completed at least once; each earned its sticker. Missing on older reels. */
  wins?: Step[];
  /** Shots played back in Cut, by id. */
  checked?: string[];
}

export interface Clip {
  id: string;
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
