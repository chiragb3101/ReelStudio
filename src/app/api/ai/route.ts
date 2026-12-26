import { aiRequest, aiResults } from "@/core/ai-contract";
import { checkLimits } from "@/server/limits";
import { buildPrompt, resultSchema } from "@/server/prompts";

export const maxDuration = 60;

const DEFAULT_MODEL = "anthropic/claude-sonnet-5.6";
const MAX_BODY = 20_000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export function GET() {
  return Response.json(
    { available: Boolean(process.env.OPENROUTER_API_KEY) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

function sameSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** The body as text, or null once it passes the limit, without reading the rest. */
async function readUpTo(request: Request, limit: number): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function POST(request: Request) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return fail(503, "The writing assistant isn't available here. You can write it yourself.");
  if (!sameSite(request)) return fail(403, "This only works from inside ReelStudio.");

  const raw = await readUpTo(request, MAX_BODY);
  if (raw === null) return fail(413, "That's too much text. Shorten it and try again.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(400, "That request didn't make sense. Reload the page and try again.");
  }
  const parsed = aiRequest.safeParse(json);
  if (!parsed.success) return fail(400, "Write a little more first, or shorten very long lines.");

  // The hosting proxy sets this; the first entry is the visitor.
  const visitor =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  let verdict;
  try {
    verdict = await checkLimits(visitor);
  } catch (e) {
    // Fail closed: a broken limiter must not mean unlimited spending.
    console.error("rate limiter failed", e);
    return fail(503, "The writing assistant is unavailable right now. You can write it yourself.");
  }
  if (verdict === "visitor") {
    return fail(429, "You've used the writing assistant a lot this hour. Try again later, or keep writing yourself.");
  }
  if (verdict === "everyone") {
    return fail(429, "The writing assistant has reached today's limit. Everything else still works.");
  }

  const { system, user } = buildPrompt(parsed.data);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
        max_tokens: 2000,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: parsed.data.task, strict: true, schema: resultSchema(parsed.data.task) },
        },
        provider: { require_parameters: true },
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(50_000)]),
    });
    if (!response.ok) {
      console.error("openrouter", response.status, (await response.text()).slice(0, 500));
      return fail(502, "The writing assistant is unavailable right now. Try again in a minute, or write it yourself.");
    }
    const reply = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const result = aiResults[parsed.data.task].safeParse(
      JSON.parse(reply.choices?.[0]?.message?.content ?? "null"),
    );
    if (!result.success) {
      console.error("openrouter reply did not match", result.error.message);
      return fail(502, "The writing assistant gave an unusable answer. Try again.");
    }
    return Response.json({ result: result.data });
  } catch (e) {
    console.error("openrouter", e);
    return fail(502, "The writing assistant took too long. Try again, or write it yourself.");
  }
}
