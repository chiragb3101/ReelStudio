import type { COMPOSED, Energy, Mood } from "./types";

export type Composed = (typeof COMPOSED)[number];
export interface Effect {
  sound: Float32Array;
  /** How long before its moment it starts, in seconds. */
  lead: number;
}

/**
 * Music and effects made from nothing, so every reel can have some without a key, a download or a licence.
 * Everything is worked out from numbers alone: the same reel always sounds the same.
 */
export const RATE = 48000;

/** Repeatable noise. */
function noise(length: number, seed = 7): Float32Array {
  let x = seed;
  return Float32Array.from({ length }, () => {
    x = (x * 16807) % 2147483647;
    return (x / 2147483647) * 2 - 1;
  });
}

const make = (seconds: number, f: (t: number, i: number) => number) =>
  Float32Array.from({ length: Math.floor(seconds * RATE) }, (_, i) => f(i / RATE, i));

/** One-pole filters are enough for drums and air. */
function low(x: Float32Array, hz: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let y = 0;
  return x.map((v) => (y += a * (v - y)));
}
function high(x: Float32Array, hz: number): Float32Array {
  const l = low(x, hz);
  return x.map((v, i) => v - l[i]);
}
const times = (x: Float32Array, f: (t: number) => number) => x.map((v, i) => v * f(i / RATE));
const TAU = Math.PI * 2;

const kick = () => make(0.34, (t) => Math.sin(TAU * (50 * t + 4.2 * (1 - Math.exp(-t / 0.045)))) * Math.exp(-t / 0.11) * 0.95);
const snare = () => times(high(noise(RATE * 0.2, 11), 900), (t) => Math.exp(-t / 0.05) * 0.5);
const clap = () => times(high(noise(RATE * 0.22, 5), 1100), (t) => (Math.exp(-t / 0.06) + (t < 0.03 ? Math.abs(Math.sin(t * 330)) : 0)) * 0.32);
const hat = () => times(high(noise(RATE * 0.06, 3), 7000), (t) => Math.exp(-t / 0.014) * 0.35);
const tak = () => {
  const n = high(low(noise(RATE * 0.11, 9), 5200), 1200);
  return make(0.11, (t, i) => Math.sin(TAU * 410 * t) * Math.exp(-t / 0.025) * 0.5 + n[i] * Math.exp(-t / 0.02) * 0.8);
};
/** A plucked string: a burst of noise going round a delay. */
function pluck(hz: number, seconds = 0.6): Float32Array {
  const size = Math.max(2, Math.round(RATE / hz));
  const ring = noise(size, Math.round(hz));
  const x = make(seconds, (t, i) => {
    const at = i % size;
    const v = ring[at];
    ring[at] = 0.497 * (v + ring[(at + 1) % size]);
    return v * Math.exp(-t / 0.25);
  });
  return high(x, 220);
}
const keys = (hz: number, seconds = 1.6) =>
  make(seconds, (t) => (Math.sin(TAU * hz * t) + 0.35 * Math.sin(TAU * hz * 2 * t) * Math.exp(-t / 0.2) + 0.12 * Math.sin(TAU * hz * 4 * t) * Math.exp(-t / 0.08)) * Math.exp(-t / 0.55) * Math.min(1, t / 0.006) * 0.34);
const bass = (hz: number, seconds: number) =>
  make(seconds, (t) => {
    let v = 0;
    for (let k = 1; k < 6; k++) v += Math.sin(TAU * hz * k * t) / k;
    return v * Math.exp(-t / (seconds * 0.7)) * Math.min(1, t / 0.004) * Math.min(1, (seconds - t) / 0.01) * 0.3;
  });
const pad = (hz: number, seconds: number) =>
  make(seconds, (t) => {
    const swell = Math.min(1, t / 0.5) * Math.min(1, (seconds - t) / 0.5);
    return (Math.sin(TAU * hz * t) + Math.sin(TAU * hz * 1.004 * t) + 0.4 * Math.sin(TAU * hz * 2.002 * t)) * swell * 0.1;
  });

/** Sixteen steps to a bar. Strings of hits: x is a full hit, o a soft one. */
interface Style {
  root: number;
  scale: "minor" | "major";
  /** Semitones above the root, a chord a bar. */
  chords: number[][];
  kick: string;
  snare: string;
  hat: string;
  tak?: string;
  lead: { voice: "pluck" | "keys"; steps: (number | null)[] };
  bass: string;
  pad: boolean;
  swing: number;
}

const _ = null;
const STYLES: Record<Mood, Style> = {
  drive: {
    root: 146.83, scale: "minor", chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [-2, 2, 5]],
    kick: "x.....x.x..x....", snare: "....x.......x...", hat: "................", tak: "..o.xo.o..o.xo.x",
    lead: { voice: "pluck", steps: [0, _, 0, 3, _, 0, 5, 3, 0, _, 0, 7, _, 5, 3, -2] }, bass: "x..x..x.x..x..x.", pad: false, swing: 0.16,
  },
  bright: {
    root: 130.81, scale: "major", chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],
    kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.",
    lead: { voice: "pluck", steps: [0, _, 7, _, 12, _, 7, 4, _, 7, _, 12, _, 7, 4, _] }, bass: "..x...x...x...x.", pad: true, swing: 0,
  },
  calm: {
    root: 130.81, scale: "major", chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],
    kick: "o.........o.....", snare: "................", hat: "....o.......o...",
    lead: { voice: "keys", steps: [0, _, _, 7, _, _, 12, _, _, _, 7, _, 4, _, _, _] }, bass: "x...............", pad: true, swing: 0,
  },
  tense: {
    root: 110, scale: "minor", chords: [[0, 3, 7], [0, 3, 7], [1, 5, 8], [0, 3, 7]],
    kick: "x.......x.......", snare: "................", hat: "o.o.o.o.o.o.o.o.",
    lead: { voice: "pluck", steps: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 3, _, 1, _] }, bass: "x.x.x.x.x.x.x.x.", pad: true, swing: 0,
  },
  lofi: {
    root: 116.54, scale: "minor", chords: [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]],
    kick: "x......x..x.....", snare: "....x.......x..o", hat: "x.x.x.x.x.x.x.x.",
    lead: { voice: "keys", steps: [_, _, 7, _, _, _, 10, _, _, 7, _, _, 3, _, _, _] }, bass: "x.........x.....", pad: false, swing: 0.2,
  },
};

export const TEMPO: Record<Mood, number> = { drive: 112, bright: 118, calm: 84, tense: 100, lofi: 78 };

function add(track: Float32Array, sound: Float32Array, at: number, gain: number) {
  const from = Math.round(at * RATE);
  for (let i = Math.max(0, -from); i < sound.length && from + i < track.length; i++) track[from + i] += sound[i] * gain;
}

/** Music for a whole reel. `energy` says how big it is at any moment. */
export function bed(mood: Mood, bpm: number, seconds: number, energy: (t: number) => Energy): Float32Array {
  const s = STYLES[mood];
  const track = new Float32Array(Math.ceil(seconds * RATE));
  const step = 60 / bpm / 4;
  const hz = (n: number) => s.root * 2 ** (n / 12);
  const kit = { kick: kick(), snare: mood === "bright" ? clap() : snare(), hat: hat(), tak: tak() };
  const notes = new Map<string, Float32Array>();
  const note = (id: string, build: () => Float32Array) => {
    let n = notes.get(id);
    if (!n) notes.set(id, (n = build()));
    return n;
  };
  for (let k = 0; k * step < seconds; k++) {
    const t = k * step;
    const at = t + (k % 2 ? step * s.swing : 0);
    const i = k % 16;
    const big = energy(t);
    if (big === "stop") continue;
    const chord = s.chords[Math.floor(k / 16) % s.chords.length];
    const hit = (row: string) => (row[i] === "x" ? 1 : row[i] === "o" ? 0.5 : 0);
    if (big !== "low" || i === 0) add(track, kit.kick, at, hit(s.kick) * (big === "high" ? 1 : 0.75));
    if (big !== "low") {
      add(track, kit.snare, at, hit(s.snare) * (big === "high" ? 0.9 : 0.55));
      add(track, kit.hat, at, hit(s.hat) * 0.6);
      if (s.tak) add(track, kit.tak, at, hit(s.tak) * (big === "high" ? 0.75 : 0.5));
      if (hit(s.bass)) add(track, note(`b${chord[0]}`, () => bass(hz(chord[0]) / 2, step * 2.4)), at, 0.55);
    }
    const lead = s.lead.steps[i];
    if (lead !== null && (big === "high" || i % 4 === 0 || mood === "calm")) {
      const n = lead + (s.chords.length > 1 ? chord[0] : 0) + 12;
      add(track, note(`l${n}`, () => (s.lead.voice === "pluck" ? pluck(hz(n)) : keys(hz(n)))), at, big === "high" ? 0.36 : 0.28);
    }
    if (i === 0 && (s.pad || big === "low")) for (const c of chord) add(track, note(`p${c}`, () => pad(hz(c), step * 16.5)), t, 0.5);
    if (i === 0 && mood === "lofi") for (const c of chord) add(track, note(`k${c}`, () => keys(hz(c), 2.4)), at, 0.3);
  }
  return low(track, 9000);
}

const mix = (a: Float32Array, b: Float32Array) => a.map((v, i) => v + (b[i] ?? 0));

const effects: Record<Composed, () => Effect> = {
  whoosh: () => {
    const n = noise(RATE * 0.42, 21);
    const [deep, air] = [high(low(n, 1400), 300), high(n, 2500)];
    return { sound: make(0.42, (t, i) => (deep[i] * (1 - t / 0.42) * 1.6 + air[i] * (t / 0.42) * 0.6) * Math.sin((Math.PI * t) / 0.42) ** 2 * 0.5), lead: 0.28 };
  },
  pop: () => ({ sound: make(0.1, (t) => Math.sin(TAU * (560 * t + 2300 * t * t)) * Math.exp(-t / 0.03) * 0.5), lead: 0 }),
  boom: () => {
    const crack = low(noise(RATE * 0.9, 13), 1800);
    return { sound: mix(make(0.9, (t) => Math.sin(TAU * (42 * t + 1.5 * (1 - Math.exp(-t / 0.06)))) * Math.exp(-t / 0.25)), times(crack, (t) => Math.exp(-t / 0.07) * 0.7)), lead: 0 };
  },
  ding: () => ({ sound: make(1.2, (t) => (Math.sin(TAU * 1175 * t) + 0.6 * Math.sin(TAU * 1760 * t) + 0.35 * Math.sin(TAU * 2350 * t)) * Math.exp(-t / 0.28) * 0.26), lead: 0 }),
  tick: () => ({ sound: make(0.03, (t) => Math.sin(TAU * 2200 * t) * Math.exp(-t / 0.006) * 0.5), lead: 0 }),
  /** A sheet laid on a table: a rustle, and the flat of it landing. */
  paper: () => {
    const n = noise(RATE * 0.26, 31);
    const rough = low(noise(RATE * 0.26, 47), 60);
    const [sheet, table] = [high(low(n, 6500), 1500), low(n, 420)];
    return { sound: make(0.26, (t, i) => sheet[i] * (0.5 + 9 * Math.abs(rough[i])) * Math.min(1, t / 0.02) * Math.exp(-t / 0.075) * 0.8 + table[i] * Math.exp(-(((t - 0.09) / 0.018) ** 2)) * 1.5), lead: 0.07 };
  },
  /** A camera: two dry clicks. */
  shutter: () => {
    const n = high(noise(RATE * 0.14, 37), 1700);
    return { sound: make(0.14, (t, i) => n[i] * (Math.exp(-t / 0.008) + (t > 0.07 ? Math.exp(-(t - 0.07) / 0.012) * 0.8 : 0)) * 0.55), lead: 0 };
  },
  riser: () => {
    const n = noise(RATE, 17);
    const air = high(n, 1800);
    return { sound: make(1, (t, i) => (air[i] * 0.35 + Math.sin(TAU * (180 * t + 260 * t * t)) * 0.16) * t ** 2 * Math.min(1, (1 - t) / 0.02)), lead: 1 };
  },
};
const made = new Map<Composed, Effect>();
export function effect(kind: Composed): Effect {
  let e = made.get(kind);
  if (!e) made.set(kind, (e = effects[kind]()));
  return e;
}
export { add };
