import { spread, tokenize } from "./captions";
import { hasScene, speakingSeconds } from "./project";
import { FPS, type Art, type Clip, type Layout, type Project, type Shot, type Transition, type Word } from "./types";

export interface Segment {
  shot: Shot;
  index: number;
  /** clip: footage. scene: made by the app. card: plain text. */
  kind: "clip" | "scene" | "card";
  /** Reel position, in whole frames so audio and picture never drift. */
  startFrame: number;
  frames: number;
  /** Seconds into the clip where this segment begins. */
  sourceStart: number;
  /** Where the footage ends. A voice that outlasts it holds the last picture. */
  sourceEnd: number;
  /** The file this segment is heard from, and where in it. Null is silence. */
  sound: { clipId: string; start: number } | null;
  /** Words as spoken, in seconds into the file of `sound`. */
  words: Word[];
  /** Where the written scene goes: around the take, or alone as "scene". Null when there is none to show. */
  layout: Layout | "scene" | null;
  /** The shot before looked different, so the picture moves into its new place. */
  fresh: boolean;
  /** How the next shot arrives, since that starts at the end of this one. */
  leaves: Transition;
}

export interface Timeline {
  segments: Segment[];
  frames: number;
  seconds: number;
}

export const MIN_SEGMENT_SECONDS = 0.3;
/** A breath after a made voice, so scenes do not trip over each other. */
const BREATH = 0.25;

export function cardSeconds(line: string): number {
  return Math.min(6, Math.max(1.6, speakingSeconds(line)));
}

export const isHalf = (layout: Layout | "scene" | null | undefined) => layout === "below" || layout === "above";

/** Where the shot's scene goes, whether it is written yet or not. Null when the take stands alone. */
export function placeOf(shot: Pick<Shot, "clipId" | "role" | "layout">): Segment["layout"] {
  if (!shot.clipId && shot.role !== "camera") return "scene";
  return shot.layout && shot.layout !== "full" ? shot.layout : null;
}

/** The scene there is was written for this line and this place in the frame. */
export const fits = (art: Art | null | undefined, shot: Pick<Shot, "line" | "clipId" | "role" | "layout">): art is Art =>
  !!art && art.line === shot.line && art.layout === placeOf(shot);

type Media = ReadonlyMap<string, Pick<Clip, "duration">>;

function measure(shot: Shot, clips: Media): Pick<Segment, "kind" | "frames" | "sourceStart" | "sourceEnd" | "sound" | "words"> | null {
  const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
  const spoken = shot.voice ? clips.get(shot.voice.clipId) : undefined;
  const from = shot.voice?.start ?? 0;
  const voice = shot.voice && spoken ? { ...shot.voice, seconds: (shot.voice.end ?? spoken.duration) - from } : null;
  const voiced = voice && {
    frames: Math.ceil((voice.seconds + BREATH) * FPS),
    sound: { clipId: voice.clipId, start: from },
    words: voice.words,
  };
  if (shot.clipId && clip) {
    const end = Math.min(shot.trimEnd, clip.duration);
    const sourceStart = Math.min(Math.max(0, shot.trimStart), Math.max(0, end - MIN_SEGMENT_SECONDS));
    if (shot.voiceOver && voiced) return { kind: "clip", sourceStart, sourceEnd: end, ...voiced };
    return {
      kind: "clip",
      sourceStart,
      sourceEnd: end,
      frames: Math.max(1, Math.floor((end - sourceStart) * FPS + 1e-6)),
      sound: { clipId: shot.clipId, start: sourceStart },
      words: shot.captions?.words ?? [],
    };
  }
  const line = shot.line.trim();
  if (!line) return null;
  if (hasScene(shot)) {
    if (voiced) return { kind: "scene", sourceStart: 0, sourceEnd: 0, ...voiced };
    const seconds = Math.max(2, speakingSeconds(line));
    const words = spread(tokenize(line), [{ start: 0.15, end: seconds - 0.4 }]);
    return { kind: "scene", sourceStart: 0, sourceEnd: 0, frames: Math.round(seconds * FPS), sound: null, words };
  }
  if (!shot.card) return null;
  return { kind: "card", sourceStart: 0, sourceEnd: 0, frames: Math.round(cardSeconds(line) * FPS), sound: null, words: [] };
}

/** Frames the last picture stays after the last word. */
const HOLD = 15;

/** Frames to add so that a cut lands on the beat, where a made voice leaves the end of a shot open. */
function toBeat(end: number, bpm: number): number {
  const half = (30 / bpm) * FPS;
  return Math.max(0, Math.round(Math.ceil(end / half - 0.05) * half) - end);
}

export function buildTimeline(project: Pick<Project, "shots" | "music">, clips: Media): Timeline {
  const segments: Segment[] = [];
  const { music } = project;
  let startFrame = 0;
  for (const shot of project.shots) {
    const measured = measure(shot, clips);
    if (!measured) continue;
    const before = segments[segments.length - 1];
    if (before) before.leaves = shot.transition ?? "cut";
    const layout = measured.kind !== "card" && fits(shot.art, shot) ? shot.art.layout : null;
    if (music && !music.off && music.bpm > 0 && measured.kind === "scene" && measured.sound) {
      measured.frames += toBeat(startFrame + measured.frames, music.bpm);
    }
    segments.push({
      shot, index: segments.length, startFrame, leaves: "cut", layout, fresh: before?.kind !== measured.kind || before.layout !== layout, ...measured,
    });
    startFrame += measured.frames;
  }
  // A drawn ending holds for a moment, so the last word is not cut by the loop.
  const last = segments.at(-1);
  if (last?.kind === "scene" && last.sound) {
    last.frames += HOLD;
    startFrame += HOLD;
  }
  return { segments, frames: startFrame, seconds: startFrame / FPS };
}

export function segmentAt(timeline: Timeline, frame: number): Segment | undefined {
  return timeline.segments.find((s) => frame >= s.startFrame && frame < s.startFrame + s.frames);
}

/** Trim silence around speech, leaving a little air so words are not clipped. */
export function trimToSpeech(
  regions: ReadonlyArray<{ start: number; end: number }>,
  duration: number,
): { start: number; end: number } {
  const first = regions[0];
  const last = regions[regions.length - 1];
  if (!first || !last) return { start: 0, end: duration };
  const start = Math.max(0, first.start - 0.15);
  const end = Math.min(duration, last.end + 0.25);
  return end - start < 0.8 ? { start: 0, end: duration } : { start, end };
}
