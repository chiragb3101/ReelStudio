import { z } from "zod";
import { aiResults, written, type AiRequest, type AiResult, type WritingTask } from "@/core/ai-contract";
import { readUpTo } from "./read";
import { speak } from "./elevenlabs";
import { buildPrompt, researchPrompt, resultSchema, scriptPrompt, type Found } from "./prompts";
import { sign, signed } from "./sign";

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

const secret = () => process.env.OPENROUTER_API_KEY ?? "";

/** Whether this server wrote the prompt. Without this, /api/ai would draw anything for anybody. */
export const wrote = (prompt: string, sig: string) => signed(secret(), `picture:${prompt}`, sig);

const chat = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) });
const model = () => env("OPENROUTER_MODEL", "anthropic/claude-sonnet-5.6");
const messages = ({ system, user }: { system: string; user: string }) => [
  { role: "system", content: system },
  { role: "user", content: user },
];

const ROOM: Partial<Record<WritingTask, number>> = { plan: 6000, script: 2500 };

async function write<T extends WritingTask>(
  task: T,
  prompt: { system: string; user: string },
  signal: AbortSignal,
): Promise<z.infer<(typeof written)[T]>> {
  const reply = chat.parse(
    await call(
      "/chat/completions",
      {
        model: model(),
        max_tokens: ROOM[task] ?? 1000,
        messages: messages(prompt),
        response_format: { type: "json_schema", json_schema: { name: task, strict: true, schema: resultSchema(task) } },
        provider: { require_parameters: true },
      },
      signal,
    ),
  );
  return written[task].parse(JSON.parse(reply.choices[0].message.content)) as z.infer<(typeof written)[T]>;
}

async function questions(request: Of<"questions">, signal: AbortSignal): Promise<AiResult<"questions">> {
  const made = await write("questions", buildPrompt(request), signal);
  return {
    questions: made.questions.slice(0, 3).map((q) => ({ text: q.text, options: q.options.filter((o) => o.trim()).slice(0, 4) })),
    assets: made.assets.slice(0, 3),
  };
}

const researched = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable(),
          annotations: z
            .array(
              z.object({
                url_citation: z
                  .object({ url: z.string(), title: z.string().optional(), content: z.string().optional() })
                  .optional(),
              }),
            )
            .optional(),
        }),
      }),
    )
    .min(1),
});

/** Looks facts up on the web when the script needs some. A script without them is still a script. */
async function research(request: Of<"script">, signal: AbortSignal): Promise<{ pages: Found[]; findings: string }> {
  try {
    const { message } = researched.parse(
      await call(
        "/chat/completions",
        {
          model: model(),
          max_tokens: 700,
          messages: messages(researchPrompt(request)),
          tools: [{ type: "openrouter:web_search", parameters: { max_results: 4, max_uses: 2, max_characters: 1200 } }],
        },
        AbortSignal.any([signal, AbortSignal.timeout(22_000)]),
      ),
    ).choices[0];
    const pages = new Map<string, Found>();
    for (const { url_citation: page } of message.annotations ?? []) {
      if (page && !pages.has(page.url)) {
        const title = page.title?.trim().slice(0, 200) || new URL(page.url).hostname;
        pages.set(page.url, { url: page.url, title, text: (page.content ?? "").slice(0, 800) });
      }
    }
    return { pages: [...pages.values()].slice(0, 8), findings: pages.size ? (message.content ?? "").slice(0, 2000) : "" };
  } catch (e) {
    signal.throwIfAborted();
    console.error("research failed", e);
    return { pages: [], findings: "" };
  }
}

const link = aiResults.script.shape.lines.element.shape.sources.element;

async function script(request: Of<"script">, signal: AbortSignal): Promise<AiResult<"script">> {
  const { pages, findings } = await research(request, signal);
  const known = new Map<string, Found>();
  for (const page of [...pages, ...request.lines.flatMap((l) => l.sources)]) {
    if (!known.has(page.url) && link.safeParse(page).success) known.set(page.url, page);
  }
  const found = [...known.values()];
  const made = await write("script", scriptPrompt(request, found, findings), signal);
  return {
    reply: made.reply.trim(),
    lines: made.lines.slice(0, 20).map(({ line, sources }) => ({
      line: line.trim(),
      // Only pages that were really found or already there: a number that points nowhere is dropped.
      sources: [...new Set(sources)].flatMap((n) => (found[n - 1] ? [{ title: found[n - 1].title, url: found[n - 1].url }] : [])).slice(0, 6),
    })),
  };
}

async function plan(request: Of<"plan">, signal: AbortSignal): Promise<AiResult<"plan">> {
  const made = await write("plan", buildPrompt(request), signal);
  if (made.shots.length !== request.script.length) throw new Error("the plan does not match its script");
  return {
    ...made,
    shots: made.shots.map((s) => {
      const prompt = s.picture.trim().slice(0, 1000);
      return { ...s, picture: prompt ? { prompt, sig: sign(secret(), `picture:${prompt}`) } : null };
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
    case "questions":
      return questions(request, signal);
    case "script":
      return script(request, signal);
    case "plan":
      return plan(request, signal);
    case "speak":
      return speak(request, signal);
    case "voice":
      return voice(request, signal);
    case "picture":
      return picture(request, signal);
    default:
      return write(request.task, buildPrompt(request), signal);
  }
}
