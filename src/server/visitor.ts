import { fromHere, isLocal } from "./own-plan";

/** The hosting proxy sets this; the first entry is the visitor. */
export const visitorOf = (request: Request) =>
  request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

export function sameSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  // On somebody's own computer a page elsewhere must not get in by giving 127.0.0.1 its own name.
  if (!origin || (isLocal() && !fromHere(request))) return false;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });
