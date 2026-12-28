import { normal } from "./captions";
import { soundOf } from "./effects";
import { openingOf } from "./hooks";
import { clipSound } from "./listen";
import { readAudio } from "./media";
import { add, bed, RATE } from "./synth";
import type { Segment, Timeline } from "./timeline";
import { FPS, SAMPLE_RATE, type Clip, type Energy, type Music, type SoundKind } from "./types";

const PER_FRAME = SAMPLE_RATE / FPS;
type Clips = ReadonlyMap<string, Clip>;

export interface Cue {
  /** Seconds into the reel. */
  at: number;
  kind: SoundKind;
  gain: number;
}

/** Every effect in the reel: what the scenes ask for, and air under the moving cuts. */
export function cuesOf(timeline: Timeline): Cue[] {
  const cues: Cue[] = [];
  for (const s of timeline.segments) {
    const heard = s.index === 0 ? openingOf(s.shot)?.sound : "";
    if (heard) cues.push({ at: 0, kind: heard, gain: 0.5 });
    const begins = s.startFrame / FPS;
    const from = s.sound?.start ?? 0;
    const moves = s.shot.transition === "zoom" || s.shot.transition === "wipe";
    // A run of whips is a rhythm, not a row of events.
    if (s.index > 0 && s.shot.transition === "whip") cues.push({ at: begins, kind: "whoosh", gain: 0.3 });
    else if (s.index > 0 && (moves || (s.layout && s.fresh))) cues.push({ at: begins, kind: "whoosh", gain: 0.5 });
    if (!s.layout) continue;
    for (const { word, kind } of s.shot.art?.sounds.slice(0, 8) ?? []) {
      const wanted = normal(word);
      const said = wanted ? s.words.find((w) => normal(w.text) === wanted) : undefined;
      if (wanted && !said) continue;
      const at = begins + (said ? Math.max(0, said.start - from) : 0);
      // One thing lands at the start, whoever asked for it.
      if (heard && at < 0.4) continue;
      if (!cues.some((c) => c.kind === kind && Math.abs(c.at - at) < 0.12)) cues.push({ at, kind, gain: 0.55 });
    }
  }
  return cues;
}

/** Stretches of the reel in which somebody speaks. */
export function speechOf(timeline: Timeline): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  for (const s of timeline.segments) {
    const shift = s.startFrame / FPS - (s.sound?.start ?? 0);
    const stop = (s.startFrame + s.frames) / FPS;
    for (const w of s.sound ? s.words : []) {
      const [start, end] = [w.start + shift, Math.min(stop, w.end + shift)];
      if (end <= start || end < s.startFrame / FPS) continue;
      const last = spans.at(-1);
      if (last && start - last.end < 0.5) last.end = Math.max(last.end, end);
      else spans.push({ start, end });
    }
  }
  return spans;
}

/** How far the music steps back at a moment: 1 when nobody speaks, `floor` under a voice, with soft shoulders. */
export function duck(t: number, spans: readonly { start: number; end: number }[], floor: number): number {
  let most = 0;
  for (const { start, end } of spans) {
    if (t < start - 0.2 || t > end + 0.45) continue;
    most = Math.max(most, t < start ? 1 - (start - t) / 0.2 : t > end ? 1 - (t - end) / 0.45 : 1);
  }
  return 1 - (1 - floor) * most;
}

const gains = new WeakMap<Clip, Promise<number>>();
/** Brings every take and voice to the same loudness, so nobody reaches for the volume between two shots. */
function levelled(clip: Clip): Promise<number> {
  let found = gains.get(clip);
  if (!found) {
    found = clipSound(clip).then(({ samples, sampleRate, speech }) => {
      let sum = 0;
      let n = 0;
      for (const r of speech) {
        for (let i = Math.floor(r.start * sampleRate); i < r.end * sampleRate; i += 3) {
          sum += (samples[i] ?? 0) ** 2;
          n++;
        }
      }
      return n ? Math.min(8, Math.max(0.25, 0.13 / Math.max(1e-4, Math.sqrt(sum / n)))) : 1;
    });
    gains.set(clip, found);
  }
  return found;
}

const files = new WeakMap<Clip, Promise<AudioBuffer>>();
/** A track from a file, whole, as loud as the app's own. */
function track(clip: Clip): Promise<AudioBuffer> {
  let found = files.get(clip);
  if (!found) {
    found = readAudio(clip.blob, 0, Math.max(1, Math.floor(Math.min(clip.duration, 200) * SAMPLE_RATE)), SAMPLE_RATE, 2).then((b) => {
      let sum = 0;
      const one = b.getChannelData(0);
      for (let i = 0; i < one.length; i += 7) sum += one[i] ** 2;
      const gain = 0.16 / Math.max(0.01, Math.sqrt((sum * 7) / one.length));
      for (let c = 0; c < b.numberOfChannels; c++) {
        const data = b.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] *= gain;
      }
      return b;
    });
    found.catch(() => files.delete(clip));
    files.set(clip, found);
  }
  return found;
}

/** A stop is a held breath: longer than this, it sounds like the music broke. */
const BREATH = 0.5;
const energyAt = (timeline: Timeline) => (t: number): Energy => {
  const s = timeline.segments.find((x) => t < (x.startFrame + x.frames) / FPS) ?? timeline.segments.at(-1);
  const energy = s?.shot.energy ?? "mid";
  return s && energy === "stop" && t - s.startFrame / FPS >= BREATH ? "low" : energy;
};
const FILE_LEVEL: Record<Energy, number> = { low: 0.75, mid: 1, high: 1.15, stop: 0 };

/**
 * The whole sound of one edit. Preview and export both take each shot's sound from here, so they cannot
 * differ. A shot's sound depends only on the edit, never on what was played before it.
 */
export class Mix {
  private music: Promise<readonly [Float32Array, Float32Array] | null> | null = null;
  private readonly spans;
  private readonly cues;
  private readonly energy;

  constructor(
    private readonly timeline: Timeline,
    private readonly clips: Clips,
    private readonly bed: Music | null,
  ) {
    this.spans = speechOf(timeline);
    this.cues = cuesOf(timeline);
    this.energy = energyAt(timeline);
  }

  private open() {
    this.music ??= (async () => {
      const { bed: m, timeline, clips } = this;
      if (!m || m.off) return null;
      const clip = m.clipId ? clips.get(m.clipId) : undefined;
      if (!clip) {
        const x = bed(m.mood, m.bpm, timeline.seconds + 1, this.energy);
        return [x, x] as const;
      }
      const b = await track(clip);
      return [b.getChannelData(0), b.getChannelData(b.numberOfChannels > 1 ? 1 : 0)] as const;
    })();
    this.music.catch(() => (this.music = null));
    return this.music;
  }

  /** Changes whenever anything heard under or around the voices does. */
  static key(timeline: Timeline, bed: Music | null): string {
    return JSON.stringify([bed && { ...bed, tracks: null, song: null }, speechOf(timeline), cuesOf(timeline), timeline.segments.map((s) => [s.sound?.clipId, s.sound?.start, s.frames, s.shot.energy])]);
  }

  /** Exactly as long as the shot's picture. */
  async segment(s: Segment): Promise<AudioBuffer> {
    const length = s.frames * PER_FRAME;
    const out = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: SAMPLE_RATE });
    const sides = [out.getChannelData(0), out.getChannelData(1)] as const;

    const clip = s.sound && this.clips.get(s.sound.clipId);
    if (clip?.hasAudio) {
      const [voice, gain] = await Promise.all([readAudio(clip.blob, s.sound?.start ?? 0, length, SAMPLE_RATE, 2), levelled(clip)]);
      // Fades out the clicks at cuts.
      const fade = Math.min(480, Math.floor(length / 4));
      sides.forEach((side, c) => {
        const data = voice.getChannelData(Math.min(c, voice.numberOfChannels - 1));
        for (let i = 0; i < length; i++) side[i] = data[i] * gain * Math.min(1, i / fade, (length - 1 - i) / fade);
      });
    }

    const begins = s.startFrame * PER_FRAME;
    const total = this.timeline.frames * PER_FRAME;
    const music = await this.open();
    if (music && this.bed) {
      const file = !!this.bed.clipId;
      const size = music[0].length;
      const gain = this.bed.volume * (file ? 1.1 : 0.9);
      const levelAt = (t: number) => (file ? FILE_LEVEL[this.energy(Math.max(0, t))] : 1);
      let g = 0;
      for (let i = 0; i < length; i++) {
        const at = begins + i;
        if (i % 64 === 0) {
          // The mean of two moments glides from one level to the next instead of clicking.
          const t = at / SAMPLE_RATE;
          const level = [0, 0.03, 0.06, 0.09].reduce((n, back) => n + levelAt(t - back) / 4, 0);
          g = gain * duck(t, this.spans, 0.45) * level * Math.min(1, (total - at) / (1.2 * SAMPLE_RATE));
        }
        sides[0][i] += music[0][at % size] * g;
        sides[1][i] += music[1][at % size] * g;
      }
    }
    for (const cue of this.cues) {
      const { sound, lead } = await soundOf(cue.kind);
      const at = cue.at - lead - s.startFrame / FPS;
      if (at * RATE < length && at * RATE + sound.length > 0) for (const side of sides) add(side, sound, at, cue.gain);
    }
    // Loud moments are rounded off rather than cut off.
    for (const side of sides) {
      for (let i = 0; i < length; i++) {
        const v = side[i];
        if (v > 0.7 || v < -0.7) side[i] = Math.sign(v) * (0.7 + 0.28 * Math.tanh((Math.abs(v) - 0.7) / 0.28));
      }
    }
    return out;
  }
}
