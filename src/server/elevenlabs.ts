import { randomInt } from "node:crypto";
import { z } from "zod";
import { CONSENT, PASSAGE, type AiRequest, type AiResult, type Challenge, type CopiedVoice } from "@/core/ai-contract";
import type { VoiceName } from "@/core/types";
import { readUpTo } from "./read";
import { sign, signed } from "./sign";

const BASE = "https://api.elevenlabs.io";
/** Marks the copies this app made, so it never touches another voice in the account. */
const PREFIX = "reelstudio-";
const MAX_REPLY = 4_000_000;

const key = () => process.env.ELEVENLABS_API_KEY ?? "";
export const canCopyVoices = () => Boolean(key());

class Refused extends Error {
  constructor(
    path: string,
    readonly status: number,
    readonly detail: string,
  ) {
    super(`elevenlabs ${path} ${status}: ${detail}`);
  }
}
/** The copy was deleted, here or to make room for somebody else's. */
export class NoSuchVoice extends Error {}

async function call(path: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(`${BASE}${path}`, { ...init, headers: { ...init.headers, "xi-api-key": key() } });
  const text = await readUpTo(response, response.ok ? MAX_REPLY : 20_000);
  if (!response.ok) throw new Refused(path, response.status, text?.slice(0, 500) ?? "long reply");
  if (text === null) throw new Error(`elevenlabs ${path}: the reply is over ${MAX_REPLY} bytes`);
  return JSON.parse(text);
}

const WORDS =
  "river copper window lemon garden silver mountain paper orange candle harbor velvet marble pepper cotton meadow lantern button planet saddle ribbon walnut thunder pocket anchor basket maple feather bridge kettle".split(" ");

const fileName = (recording: Blob) => (recording.type.includes("mp4") ? "recording.m4a" : "recording.webm");
const seal = ({ words, until }: Pick<Challenge, "words" | "until">) => `words:${until}:${words}`;

/** Fresh words nobody can have a recording of, good for ten minutes. */
export function newChallenge(): Challenge {
  const left = [...WORDS];
  const words = Array.from({ length: 5 }, () => left.splice(randomInt(left.length), 1)[0]).join(" ");
  const until = Date.now() + 10 * 60_000;
  return { words, until, sig: sign(key(), seal({ words, until })) };
}

export const isOurs = (c: Challenge) => signed(key(), seal(c), c.sig) && c.until > Date.now();
export const isCopy = (v: CopiedVoice) => signed(key(), `voice:${v.id}`, v.sig);

const plain = (text: string): string[] => text.toLowerCase().match(/[a-z]+/g) ?? [];

/**
 * At least four of the five words and the heart of the consent sentence; recognition is not perfect.
 * And little besides the text on screen, or somebody else's speech could follow the consent.
 */
export function agreed(transcript: string, words: string): boolean {
  const heard = plain(transcript);
  const found = plain(words).filter((w) => heard.includes(w)).length;
  const shown = plain(`${CONSENT} Today's words are ${words}. ${PASSAGE}`);
  const known = new Set(shown);
  if (heard.length > shown.length * 1.3 || heard.filter((w) => known.has(w)).length < heard.length * 0.75) return false;
  return found >= 4 && ["own", "voice", "agree", "copy"].filter((w) => heard.includes(w)).length >= 3;
}

const transcript = z.object({
  text: z.string(),
  words: z.array(z.object({ type: z.string().nullish(), speaker_id: z.string().nullish() })).nullish(),
});

/** One person speaking. A stray word heard as another speaker does not count. */
export function alone(words: z.infer<typeof transcript>["words"]): boolean {
  const counts = new Map<string, number>();
  for (const w of words ?? []) {
    if (w.type === "word" && w.speaker_id) counts.set(w.speaker_id, (counts.get(w.speaker_id) ?? 0) + 1);
  }
  const all = [...counts.values()];
  return !all.length || Math.max(...all) >= 0.9 * all.reduce((a, b) => a + b, 0);
}

export async function saidIt(recording: Blob, { words }: Challenge, signal: AbortSignal): Promise<boolean> {
  const body = new FormData();
  body.set("model_id", "scribe_v2");
  body.set("language_code", "en");
  body.set("diarize", "true");
  body.set("file", recording, fileName(recording));
  const heard = transcript.parse(await call("/v1/speech-to-text", { method: "POST", body, signal }));
  return agreed(heard.text, words) && alone(heard.words);
}

const list = z.object({ voices: z.array(z.object({ voice_id: z.string(), name: z.string() })) });

/** Frees the place of the copy made longest ago. Its owner is asked to record again. */
async function makeRoom(signal: AbortSignal): Promise<boolean> {
  const query = new URLSearchParams({
    search: PREFIX, voice_type: "personal", sort: "created_at_unix", sort_direction: "asc", page_size: "10",
  });
  const { voices } = list.parse(await call(`/v2/voices?${query}`, { signal }));
  const oldest = voices.find((v) => v.name.startsWith(PREFIX));
  if (oldest) await call(`/v1/voices/${encodeURIComponent(oldest.voice_id)}`, { method: "DELETE", signal });
  return !!oldest;
}

export async function copy(recording: Blob, signal: AbortSignal): Promise<CopiedVoice> {
  const add = async () => {
    const body = new FormData();
    body.set("name", `${PREFIX}${Date.now()}`);
    body.set("remove_background_noise", "true");
    body.set("files", recording, fileName(recording));
    return z.object({ voice_id: z.string() }).parse(await call("/v1/voices/add", { method: "POST", body, signal }));
  };
  const { voice_id: id } = await add().catch(async (e: unknown) => {
    const full = e instanceof Refused && /limit/.test(e.detail) && /voice/.test(e.detail);
    if (full && (await makeRoom(signal))) return add();
    throw e;
  });
  return { id, sig: sign(key(), `voice:${id}`) };
}

export async function forget({ id }: CopiedVoice, signal: AbortSignal): Promise<void> {
  await call(`/v1/voices/${encodeURIComponent(id)}`, { method: "DELETE", signal }).catch((e: unknown) => {
    if (!gone(e)) throw e;
  });
}

const gone = (e: unknown) => e instanceof Refused && (e.status === 404 || /voice_not_found|does not exist/.test(e.detail));

const speech = z.object({
  audio_base64: z.string().min(1),
  alignment: z
    .object({
      characters: z.array(z.string()),
      character_start_times_seconds: z.array(z.number()),
      character_end_times_seconds: z.array(z.number()),
    })
    .nullable(),
});

/** ElevenLabs times letters; captions need words. */
export function wordsFrom(a: z.infer<typeof speech>["alignment"]): AiResult<"speak">["words"] {
  const words: AiResult<"speak">["words"] = [];
  let open = false;
  a?.characters.forEach((c, i) => {
    if (!c.trim()) {
      open = false;
      return;
    }
    const end = a.character_end_times_seconds[i] ?? 0;
    const last = words.at(-1);
    if (open && last) {
      last.text += c;
      last.end = end;
    } else words.push({ text: c, start: a.character_start_times_seconds[i] ?? 0, end });
    open = true;
  });
  return words;
}

async function say(line: string, id: string, model: string, signal: AbortSignal): Promise<AiResult<"speak">> {
  const said = speech.parse(
    await call(`/v1/text-to-speech/${encodeURIComponent(id)}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: line, model_id: model }),
      signal,
    }),
  );
  return { audio: said.audio_base64, type: "audio/mpeg", words: wordsFrom(said.alignment) };
}

/** ElevenLabs' own voices, which every account has. */
const STOCK: Record<VoiceName, string> = {
  sarah: "EXAVITQu4vr4xnSDxMaL",
  george: "JBFqnCBsd6RMkjVDRZzb",
  jessica: "cgSgspJ2msm6clMCkdW9",
  brian: "nPczCjzI2devNBz1zQrb",
};
/** The quicker model, at half the letters of the one copies are read with. */
export const readStock = (line: string, by: VoiceName, signal: AbortSignal) =>
  say(line, STOCK[by], process.env.ELEVENLABS_STOCK_MODEL || "eleven_flash_v2_5", signal);

export async function speak({ line, id }: Extract<AiRequest, { task: "speak" }>, signal: AbortSignal): Promise<AiResult<"speak">> {
  try {
    return await say(line, id, process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2", signal);
  } catch (e) {
    throw gone(e) ? new NoSuchVoice() : e;
  }
}
