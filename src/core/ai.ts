import { aiResults, type AiRequest, type AiResult } from "./ai-contract";
import { UserError } from "./media";

/** Ask the server's writing assistant. Throws UserError with a readable message. */
export async function askAi<R extends AiRequest>(
  request: R,
  signal?: AbortSignal,
): Promise<AiResult<R["task"]>> {
  let response: Response;
  try {
    response = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new UserError("We couldn't reach the writing assistant. Check your connection.");
  }
  const body = (await response.json().catch(() => null)) as
    | { result?: unknown; error?: string }
    | null;
  const parsed = aiResults[request.task].safeParse(body?.result);
  if (!response.ok || !parsed.success) {
    throw new UserError(
      body?.error ?? "The writing assistant didn't answer properly. Try again, or write it yourself.",
    );
  }
  return parsed.data as AiResult<R["task"]>;
}
