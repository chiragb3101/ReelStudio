import { FPS, type Project, type Shot, type Clip } from "./types";
import { speakingSeconds } from "./project";

export interface Segment {
  shot: Shot;
  index: number;
  kind: "clip" | "card";
  /** Reel position, in whole frames so audio and picture never drift. */
  startFrame: number;
  frames: number;
  /** Seconds into the clip where this segment begins. */
  sourceStart: number;
}

export interface Timeline {
  segments: Segment[];
  frames: number;
  seconds: number;
}

export const MIN_SEGMENT_SECONDS = 0.3;

export function cardSeconds(line: string): number {
  return Math.min(6, Math.max(1.6, speakingSeconds(line)));
}

export function buildTimeline(
  project: Pick<Project, "shots">,
  clips: ReadonlyMap<string, Pick<Clip, "duration">>,
): Timeline {
  const segments: Segment[] = [];
  let startFrame = 0;
  for (const shot of project.shots) {
    const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
    let frames: number;
    let kind: Segment["kind"];
    let sourceStart = 0;
    if (clip) {
      const end = Math.min(shot.trimEnd, clip.duration);
      sourceStart = Math.min(Math.max(0, shot.trimStart), Math.max(0, end - MIN_SEGMENT_SECONDS));
      frames = Math.max(1, Math.floor((end - sourceStart) * FPS + 1e-6));
      kind = "clip";
    } else if (shot.card && shot.line.trim()) {
      frames = Math.round(cardSeconds(shot.line) * FPS);
      kind = "card";
    } else {
      continue;
    }
    segments.push({ shot, index: segments.length, kind, startFrame, frames, sourceStart });
    startFrame += frames;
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
