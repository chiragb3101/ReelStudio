import { aiRequest, type AiRequest } from "@/core/ai-contract";
import { CENTS, checkLimits } from "@/server/limits";
import { answer, wrote } from "@/server/openrouter";
import { readUpTo } from "@/server/read";

export const maxDuration = 60;

const MAX_BODY = 20_000;

const FAILED: Record<AiRequest["task"], string> = {
  reel: "The reel couldn't be written this time. Nothing was lost. Try again in a minute.",
  graphic: "That graphic couldn't be made. Try again, or change it by hand.",
  rewrite: "The line couldn't be rewritten. Try again, or change it yourself.",
  post: "The post text couldn't be written. Try again, or write it yourself.",
  voice: "The voice couldn't be made. Try again in a minute.",
  picture: "The picture couldn't be made. Try again in a minute.",
};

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

export async function POST(request: Request) {
  if (!process.env.OPENROUTER_API_KEY) return fail(503, "AI isn't switched on here. You can write and film it yourself.");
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
  const { data } = parsed;
  if (data.task === "picture" && !wrote(data.prompt, data.sig)) {
    return fail(403, "That picture can't be made any more. Make the reel again to get new ones.");
  }

  // The hosting proxy sets this; the first entry is the visitor.
  const visitor =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  let verdict;
  try {
    verdict = await checkLimits(visitor, CENTS[data.task]);
  } catch (e) {
    // Fail closed: a broken limiter must not mean unlimited spending.
    console.error("rate limiter failed", e);
    return fail(503, "AI is unavailable right now. You can write and film it yourself.");
  }
  if (verdict === "visitor") {
    return fail(429, "You've made a lot this hour. Try again later. Everything you have still works.");
  }
  if (verdict === "everyone") {
    return fail(429, "AI has reached today's limit here. Everything you have still works.");
  }

  try {
    // Finish inside maxDuration, so the person gets a sentence and not a gateway error.
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
    return Response.json({ result: await answer(data, signal) });
  } catch (e) {
    console.error(e);
    return fail(502, FAILED[data.task]);
  }
}
