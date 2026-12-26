import { z } from "zod";
import { aiResults, challenge, copiedVoice, type AiRequest, type AiResult, type Challenge, type CopiedVoice } from "./ai-contract";
import { UserError } from "./media";

/** The voice copy is no longer there, so it has to be made again. */
export class VoiceGone extends UserError {}

async function call<T>(path: string, init: RequestInit, shape: z.ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new UserError("We couldn't reach the server. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => null)) as { result?: unknown; error?: string } | null;
  const parsed = shape.safeParse(body?.result);
  if (response.status === 410 && body?.error) throw new VoiceGone(body.error);
  if (!response.ok || !parsed.success) {
    throw new UserError(body?.error ?? "That didn't come back properly. Try again in a minute.");
  }
  return parsed.data;
}

/** Ask the server's AI for something. Throws UserError with a readable message. */
export async function askAi<R extends AiRequest>(request: R, signal?: AbortSignal): Promise<AiResult<R["task"]>> {
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    ...(signal ? { signal } : {}),
  };
  return (await call<unknown>("/api/ai", init, aiResults[request.task])) as AiResult<R["task"]>;
}

/** The words to read out before a voice may be copied. */
export const askChallenge = (signal: AbortSignal): Promise<Challenge> => call("/api/voice", { signal }, challenge);

export function copyVoice(recording: Blob, read: Challenge): Promise<CopiedVoice> {
  const form = new FormData();
  form.set("recording", recording);
  form.set("challenge", JSON.stringify(read));
  return call("/api/voice", { method: "POST", body: form }, copiedVoice);
}

const KEY = "reelstudio-voice";

/** The voice copied from this device, if there is one. It belongs to the person, not to one reel. */
export function myVoice(): CopiedVoice | null {
  try {
    return copiedVoice.parse(JSON.parse(localStorage.getItem(KEY) ?? ""));
  } catch {
    return null;
  }
}

/** Says whether it could be stored. */
export function keepVoice(voice: CopiedVoice | null): boolean {
  try {
    if (voice) localStorage.setItem(KEY, JSON.stringify(voice));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** Delete the copy where it is kept, then here. */
export async function deleteVoice(voice: CopiedVoice): Promise<void> {
  await call(
    "/api/voice",
    { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(voice) },
    z.object({ deleted: z.literal(true) }),
  );
  keepVoice(null);
}
