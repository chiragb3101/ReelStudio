import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { canPost, COOKIE, InstagramError, loginPage, seal, signIn, STATE } from "@/server/instagram";

/** Runs in the small window: tells the app how it went and closes itself. */
function ending(error: string | null): Response {
  const told = JSON.stringify({ error }).replace(/</g, "\\u003c");
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Instagram</title><body style="font:16px system-ui;padding:32px"><p>${error ? "That didn't work." : "Connected."} You can close this and go back to ReelStudio.</p><script>new BroadcastChannel("instagram").postMessage(${told});window.close()</script>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

/** Sends the person to Meta to agree, and takes them back in when they have. */
export async function GET(request: Request) {
  if (!canPost()) return ending("Posting to Instagram isn't switched on here.");
  const url = new URL(request.url);
  const back = `${url.origin}/api/instagram/connect`;
  const jar = await cookies();
  const kept = { httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", path: "/api/instagram" } as const;

  if (!url.searchParams.has("code") && !url.searchParams.has("error")) {
    const state = randomBytes(24).toString("base64url");
    jar.set(STATE, state, { ...kept, maxAge: 600 });
    return Response.redirect(loginPage(back, state), 302);
  }
  const state = jar.get(STATE)?.value;
  jar.delete({ name: STATE, path: kept.path });
  const code = url.searchParams.get("code");
  if (!code) return ending("Instagram wasn't connected.");
  if (!state || state !== url.searchParams.get("state")) return ending("That took too long. Connect again.");
  try {
    const who = await signIn(code, back, AbortSignal.timeout(25_000));
    // Meta's own permission ends after sixty days.
    jar.set(COOKIE, seal(who), { ...kept, maxAge: 59 * 24 * 3600 });
    return ending(null);
  } catch (e) {
    if (!(e instanceof InstagramError)) console.error("instagram sign-in", e);
    return ending(e instanceof InstagramError ? e.message : "Instagram didn't answer. Try again in a minute.");
  }
}
