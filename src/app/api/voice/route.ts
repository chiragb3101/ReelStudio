import { challenge, copiedVoice } from "@/core/ai-contract";
import { canCopyVoices, copy, forget, isCopy, isOurs, newChallenge, saidIt } from "@/server/elevenlabs";
import { checkLimits, COPY_CENTS } from "@/server/limits";
import { readUpToBytes } from "@/server/read";
import { fail, sameSite, visitorOf } from "@/server/visitor";

export const maxDuration = 60;

/** A minute and a half of speech is well under this, and hosts such as Vercel stop at 4.5 MB. */
const MAX_BODY = 4_000_000;
const OFF = "Copying a voice isn't switched on here. You can record your lines instead.";

/** Fresh words to read out. */
export function GET() {
  if (!canCopyVoices()) return fail(503, OFF);
  return Response.json({ result: newChallenge() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!canCopyVoices()) return fail(503, OFF);
  if (!sameSite(request)) return fail(403, "This only works from inside ReelStudio.");
  const body = await readUpToBytes(request, MAX_BODY);
  if (!body) return fail(413, "That recording is too long. About a minute is enough.");
  let recording: FormDataEntryValue | null;
  let read;
  try {
    const form = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
    recording = form.get("recording");
    read = challenge.safeParse(JSON.parse(String(form.get("challenge"))));
  } catch {
    return fail(400, "That recording didn't arrive whole. Try again.");
  }
  if (!(recording instanceof Blob) || recording.size < 20_000) return fail(400, "That recording is too short. Read the whole text.");
  if (!read.success || !isOurs(read.data)) return fail(403, "Those words have run out. Close this, open it again and read the new ones.");

  try {
    const verdict = await checkLimits(visitorOf(request), COPY_CENTS);
    if (verdict !== "ok") return fail(429, "No more voices can be copied right now. Record your lines instead, or try later.");
  } catch (e) {
    console.error("rate limiter failed", e);
    return fail(503, "Copying a voice is unavailable right now. Record your lines instead.");
  }
  try {
    // Not stopped when the browser goes away: a copy made half-way would be nobody's to delete.
    const signal = AbortSignal.timeout(55_000);
    if (!(await saidIt(recording, read.data, signal))) {
      return fail(422, "We couldn't match that to the text. Read it out loud by yourself, exactly as written.");
    }
    const voice = await copy(recording, signal);
    if (request.signal.aborted) await forget(voice, AbortSignal.timeout(4_000));
    return Response.json({ result: voice });
  } catch (e) {
    console.error(e);
    return fail(502, "Your voice couldn't be copied. Try again in a minute, or record your lines instead.");
  }
}

export async function DELETE(request: Request) {
  if (!canCopyVoices()) return fail(503, OFF);
  if (!sameSite(request)) return fail(403, "This only works from inside ReelStudio.");
  const parsed = copiedVoice.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isCopy(parsed.data)) return fail(403, "That voice can't be deleted from here.");
  try {
    await forget(parsed.data, AbortSignal.timeout(20_000));
    return Response.json({ result: { deleted: true } });
  } catch (e) {
    console.error(e);
    return fail(502, "Your voice couldn't be deleted. Try again in a minute.");
  }
}
