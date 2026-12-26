import { alignTokens, findSpeech, snapToSpeech, spread, tokenize, withScriptSpelling } from "./captions";
import { latin } from "./hindi";
import { readAudio } from "./media";
import type { Captions, Clip, Word } from "./types";
import type { WhisperReply, WhisperRequest } from "./whisper.worker";

const RATE = 16000;

export type ListenProgress =
  | { phase: "download"; fraction: number }
  | { phase: "listening" };

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (w: Word[]) => void; reject: (e: Error) => void }>();
const watchers = new Set<(p: ListenProgress) => void>();

function failAll(message: string) {
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) w.reject(new Error(message));
  waiting.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (event: MessageEvent<WhisperReply>) => {
    const m = event.data;
    if (m.kind === "download") {
      const fraction = m.total ? m.loaded / m.total : 0;
      watchers.forEach((w) => w({ phase: "download", fraction }));
    } else if (m.kind === "ready") {
      watchers.forEach((w) => w({ phase: "listening" }));
    } else {
      const job = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.kind === "result") job?.resolve(m.words);
      else job?.reject(new Error(m.message));
    }
  };
  worker.onerror = () => failAll("The caption engine stopped.");
  return worker;
}

function transcribe(audio: Float32Array, language: string, signal: AbortSignal): Promise<Word[]> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const id = nextId++;
    const stop = () => {
      waiting.delete(id);
      if (waiting.size === 0) failAll("cancelled");
      reject(signal.reason instanceof Error ? signal.reason : new Error("cancelled"));
    };
    signal.addEventListener("abort", stop, { once: true });
    waiting.set(id, {
      resolve: (w) => {
        signal.removeEventListener("abort", stop);
        resolve(w);
      },
      reject: (e) => {
        signal.removeEventListener("abort", stop);
        reject(e);
      },
    });
    const message: WhisperRequest = { id, audio, language };
    getWorker().postMessage(message, [audio.buffer]);
  });
}

export interface ClipSound {
  samples: Float32Array;
  sampleRate: number;
  speech: { start: number; end: number }[];
}

const sounds = new WeakMap<Clip, Promise<ClipSound>>();

/** Mono audio and speech regions for a whole clip, decoded once. */
export function clipSound(clip: Clip): Promise<ClipSound> {
  let found = sounds.get(clip);
  if (!found) {
    found = (async () => {
      if (!clip.hasAudio) return { samples: new Float32Array(0), sampleRate: RATE, speech: [] };
      const frames = Math.max(1, Math.floor(clip.duration * RATE));
      const buffer = await readAudio(clip.blob, 0, frames, RATE, 1);
      const samples = buffer.getChannelData(0);
      return { samples, sampleRate: RATE, speech: findSpeech(samples, RATE) };
    })();
    found.catch(() => sounds.delete(clip));
    sounds.set(clip, found);
  }
  return found;
}

/** Instant captions: the script line spread over the parts where someone is talking. */
export async function estimateCaptions(clip: Clip, line: string): Promise<Captions | null> {
  const words = spread(tokenize(line), (await clipSound(clip)).speech);
  return words.length ? { words, source: "estimated", line } : null;
}

/** Put typed captions on a clip that has none yet. */
export async function captionByHand(
  clip: Clip,
  text: string,
  trim: { start: number; end: number },
): Promise<Captions | null> {
  const { speech } = await clipSound(clip);
  const inside = speech
    .map((r) => ({ start: Math.max(r.start, trim.start), end: Math.min(r.end, trim.end) }))
    .filter((r) => r.end - r.start > 0.1);
  const words = spread(tokenize(text), inside.length ? inside : [trim]);
  return words.length ? { words, source: "edited", line: text } : null;
}

/** Every word actually said in a clip, timed, using a speech model that runs on this device. */
export async function hearClip(
  clip: Clip,
  language: string,
  signal: AbortSignal,
  onProgress?: (p: ListenProgress) => void,
): Promise<Word[]> {
  const { samples, speech } = await clipSound(clip);
  // Speech models invent words for silence, so never ask about it.
  if (!speech.length) return [];
  if (onProgress) watchers.add(onProgress);
  try {
    const words = await transcribe(samples.slice(), language === "hinglish" ? "hi" : language, signal);
    const real = words
      .filter((w) => speech.some((r) => w.start < r.end + 0.4 && w.end > r.start - 0.4))
      .map((w) => ({ ...w, end: Math.min(w.end, clip.duration) }))
      .filter((w) => w.end > w.start);
    return snapToSpeech(real, speech);
  } finally {
    if (onProgress) watchers.delete(onProgress);
  }
}

export async function hearCaptions(
  clip: Clip,
  line: string,
  language: string,
  signal: AbortSignal,
  onProgress?: (p: ListenProgress) => void,
): Promise<Captions | null> {
  const heard = await hearClip(clip, language, signal, onProgress);
  if (!heard.length) return null;
  const script = tokenize(line);
  if (language !== "en" && script.length) {
    // The small model often mishears other languages. When it recognised too little, what was written is
    // the better guess, laid over the parts where somebody speaks.
    const known = alignTokens(script, heard.map((w) => w.text)).filter((i) => i >= 0).length;
    if (known < script.length / 2) return { words: spread(script, (await clipSound(clip)).speech), source: "heard", line };
  }
  return { words: asWritten(withScriptSpelling(heard, line), language), source: "heard", line };
}

/** Hinglish is heard as Hindi, but read in Latin letters. */
export const asWritten = (words: Word[], language: string): Word[] =>
  language === "hinglish" ? words.map((w) => ({ ...w, text: latin(w.text) })) : words;

export const LANGUAGES: ReadonlyArray<{ code: string; name: string }> = [
  { code: "en", name: "English" },
  { code: "hinglish", name: "Hinglish" },
  { code: "hi", name: "Hindi" },
  { code: "es", name: "Spanish" },
  { code: "pt", name: "Portuguese" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "it", name: "Italian" },
  { code: "nl", name: "Dutch" },
  { code: "id", name: "Indonesian" },
  { code: "tr", name: "Turkish" },
  { code: "pl", name: "Polish" },
  { code: "ru", name: "Russian" },
  { code: "uk", name: "Ukrainian" },
  { code: "vi", name: "Vietnamese" },
];
