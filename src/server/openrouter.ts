import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { written, type AiRequest, type AiResult, type WritingTask } from "@/core/ai-contract";
import { readUpTo } from "./read";
import { buildPrompt, resultSchema, type WritingRequest } from "./prompts";

const BASE = "https://openrouter.ai/api/v1";
const env = (name: string, fallback: string) => process.env[name] || fallback;

/** Hosts such as Vercel refuse to pass on more than 4.5 MB, so more is no use to anybody. */
const MAX_REPLY = 4_000_000;

type Of<T extends AiRequest["task"]> = Extract<AiRequest, { task: T }>;

/** Throws on anything but a good answer; the details go to the log, never to the visitor. */
async function call(path: string, body: Record<string, unknown>, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const text = await readUpTo(response, response.ok ? MAX_REPLY : 20_000);
  if (!response.ok) throw new Error(`openrouter ${path} ${response.status}: ${text?.slice(0, 500) ?? "long reply"}`);
  if (text === null) throw new Error(`openrouter ${path}: the reply is over ${MAX_REPLY} bytes`);
  return JSON.parse(text);
}

const sign = (prompt: string) =>
  createHmac("sha256", process.env.OPENROUTER_API_KEY ?? "").update(`picture:${prompt}`).digest("base64url");

/** Whether this server wrote the prompt. Without this, /api/ai would draw anything for anybody. */
export function wrote(prompt: string, sig: string): boolean {
  const a = Buffer.from(sign(prompt));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

const chat = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) });

async function write<T extends WritingTask>(
  task: T,
  request: WritingRequest,
  signal: AbortSignal,
): Promise<z.infer<(typeof written)[T]>> {
  const { system, user } = buildPrompt(request);
  const reply = chat.parse(
    await call(
      "/chat/completions",
      {
        model: env("OPENROUTER_MODEL", "anthropic/claude-sonnet-5.6"),
        max_tokens: task === "reel" ? 6000 : 1000,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: { type: "json_schema", json_schema: { name: task, strict: true, schema: resultSchema(task) } },
        provider: { require_parameters: true },
      },
      signal,
    ),
  );
  return written[task].parse(JSON.parse(reply.choices[0].message.content)) as z.infer<(typeof written)[T]>;
}

async function reel(request: Of<"reel">, signal: AbortSignal): Promise<AiResult<"reel">> {
  const { script } = request;
  const made = await write("reel", request, signal);
  if (script.length && made.shots.length !== script.length) throw new Error("the reel does not match its script");
  if (!script.length && made.shots.length < 3) throw new Error("the reel is too short");
  return {
    ...made,
    shots: made.shots.slice(0, 20).map((s, i) => {
      const prompt = s.picture.trim().slice(0, 1000);
      // A script someone wrote is theirs; the model does not get to touch it.
      return { ...s, line: script[i] ?? s.line, picture: prompt ? { prompt, sig: sign(prompt) } : null };
    }),
  };
}

const speech = z.object({
  audio: z.string().min(1),
  media_type: z.string().default("audio/mpeg"),
  words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })).default([]),
});

async function voice({ line, by }: Of<"voice">, signal: AbortSignal): Promise<AiResult<"voice">> {
  const said = speech.parse(
    await call(
      "/audio/speech",
      {
        model: env("OPENROUTER_VOICE_MODEL", "elevenlabs/eleven-flash-v2.5"),
        input: line,
        voice: by,
        response_format: "mp3",
        timestamp_granularities: ["word"],
      },
      signal,
    ),
  );
  return { audio: said.audio, type: said.media_type, words: said.words };
}

const images = z.object({
  data: z.array(z.object({ b64_json: z.string().min(1), media_type: z.string().default("image/jpeg") })).min(1),
});

async function picture({ prompt }: Of<"picture">, signal: AbortSignal): Promise<AiResult<"picture">> {
  const { data } = images.parse(
    await call(
      "/images",
      {
        model: env("OPENROUTER_IMAGE_MODEL", "black-forest-labs/flux-3-image-klein"),
        prompt: `${prompt}\n\nVertical 9:16 photograph, natural light, shallow depth of field, uncluttered. The scene fills the frame to every edge, with no borders, bands or blank areas. No words, letters, logos or watermarks anywhere. No recognisable real person.`,
        aspect_ratio: "9:16",
        resolution: "1K",
        output_format: "jpeg",
      },
      signal,
    ),
  );
  return { image: data[0].b64_json, type: data[0].media_type };
}

export function answer(request: AiRequest, signal: AbortSignal): Promise<AiResult<AiRequest["task"]>> {
  switch (request.task) {
    case "reel":
      return reel(request, signal);
    case "voice":
      return voice(request, signal);
    case "picture":
      return picture(request, signal);
    default:
      return write(request.task, request, signal);
  }
}
