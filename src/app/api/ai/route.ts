import { aiRequest, type AiRequest } from "@/core/ai-contract";
import { checkLimits, costOf } from "@/server/limits";
import { canCopyVoices, isCopy, NoSuchVoice } from "@/server/elevenlabs";
import { answer, canDraw, canRead, wrote } from "@/server/openrouter";
import { PlanError, plansFor } from "@/server/own-plan";
import { readUpTo } from "@/server/read";
import { fail, sameSite, visitorOf } from "@/server/visitor";

/** Writing a scene as code can take two minutes. */
export const maxDuration = 180;

const MAX_BODY = 60_000;
/** With stills to look at. Vercel passes on 4.5 MB at most. */
const MAX_WITH_PICTURES = 1_600_000;

const FAILED: Record<AiRequest["task"], string> = {
  questions: "We couldn't get your questions ready. Try again in a minute.",
  outline: "The outline couldn't be made this time. Try again in a minute.",
  direct: "That didn't work this time. Nothing was changed. Try again in a minute.",
  script: "The script couldn't be written this time. Nothing was lost. Try again in a minute.",
  plan: "Your shots couldn't be planned this time. Nothing was lost. Try again in a minute.",
  heroes: "No characters came back. Try again, or go on without one.",
  rewrite: "The line couldn't be rewritten. Try again, or change it yourself.",
  openings: "Other lines couldn't be written. Try again, or change it yourself.",
  scene: "That animation couldn't be made. Try again in a minute.",
  coach: "The director couldn't look at that take just now. Try again, or trust your own eye.",
  review: "The review didn't work this time. Try again in a minute.",
  music: "The track couldn't be made. The built-in music still works.",
  post: "The post text couldn't be written. Try again, or write it yourself.",
  voice: "The voice couldn't be made. Try again in a minute.",
  speak: "Your voice couldn't be used just now. Try again in a minute.",
  picture: "The picture couldn't be made. Try again in a minute.",
};

export async function GET(request: Request) {
  const { local, using } = await plansFor(request);
  return Response.json(
    { available: Boolean(using) || canDraw(), copiesVoices: canCopyVoices(), composes: canDraw(), local },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!sameSite(request)) return fail(403, "This only works from inside ReelStudio.");

  const raw = await readUpTo(request, MAX_WITH_PICTURES);
  if (raw === null) return fail(413, "That's too much text. Shorten it and try again.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(400, "That request didn't make sense. Reload the page and try again.");
  }
  const seen = typeof json === "object" && json !== null && "frames" in json;
  if (raw.length > MAX_BODY && !seen) return fail(413, "That's too much text. Shorten it and try again.");
  const parsed = aiRequest.safeParse(json);
  if (!parsed.success) return fail(400, "Write a little more first, or shorten very long lines.");
  const { data } = parsed;
  if (data.task === "picture" && !wrote(data.prompt, data.sig)) {
    return fail(403, "That picture can't be made any more. Change the line and approve the script again to get new ones.");
  }
  if (data.task === "speak" && !(canCopyVoices() && isCopy(data))) {
    return fail(410, "Your copied voice can't be used here any more. Copy it again, or record the line.");
  }

  // Writing goes on the person's own plan when there is one; voices, pictures and music never can.
  const { using: plan, local } = await plansFor(request);
  if (data.task === "voice" ? !canRead() : data.task === "picture" || data.task === "music" ? !canDraw() : data.task !== "speak" && !plan && !canDraw()) {
    return fail(503, data.task === "voice" ? "There is no voice to read this here. Record the line yourself, or add an ElevenLabs key." : "AI isn't switched on here. You can write and film it yourself.");
  }

  let verdict;
  try {
    // On their own computer people spend only what is theirs.
    verdict = local ? "ok" : await checkLimits(visitorOf(request), costOf(data));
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
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(data.task === "scene" || data.task === "script" ? 170_000 : data.task === "music" || data.task === "plan" || data.task === "outline" || data.task === "openings" ? 110_000 : 55_000)]);
    return Response.json({ result: await answer(data, { signal, plan }) });
  } catch (e) {
    if (e instanceof PlanError) return fail(429, e.message);
    if (e instanceof NoSuchVoice) return fail(410, "Your copied voice is no longer stored. Copy it again, or record the line.");
    console.error(e);
    return fail(502, FAILED[data.task]);
  }
}
