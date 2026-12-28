import { MAX_SDP, pairAsk, pairState, type PairState } from "@/core/pair";
import { MemoryLimiter } from "@/server/limits";
import { isLocal } from "@/server/own-plan";
import { pairs } from "@/server/pairs";
import { readUpTo } from "@/server/read";
import { fail, sameSite, visitorOf } from "@/server/visitor";

const say = (result: unknown) => Response.json({ result }, { headers: { "Cache-Control": "no-store" } });
const DEFAULT_ICE: PairState["ice"] = [{ urls: "stun:stun.l.google.com:19302" }];
const taken = new MemoryLimiter();

function iceServers(): PairState["ice"] {
  const set = process.env.PAIR_ICE_SERVERS;
  if (!set) return DEFAULT_ICE;
  try {
    return pairState.shape.ice.parse(JSON.parse(set));
  } catch {
    console.error("PAIR_ICE_SERVERS is not a list of ICE servers");
    return DEFAULT_ICE;
  }
}

/**
 * A phone cannot open a site that only this computer can reach, so then the two meet at a public copy of the app.
 * Off unless whoever runs this names one.
 */
function meetingPlace(): string | null {
  if (!isLocal()) return null;
  const url = process.env.REELSTUDIO_PHONE_URL?.replace(/\/+$/, "");
  return url && /^https:\/\/[^/]+$/.test(url) ? url : "";
}
const forward = (site: string, init: RequestInit = {}) =>
  fetch(`${site}/api/pair`, { ...init, redirect: "error", signal: AbortSignal.timeout(10_000), headers: { "Content-Type": "application/json", Origin: site } });

export async function GET() {
  const off: PairState = { available: false, site: "", ice: [] };
  const site = meetingPlace();
  if (site === null) return say({ available: !!pairs(), site: "", ice: iceServers() } satisfies PairState);
  if (!site) return say(off);
  try {
    const body = (await (await forward(site)).json()) as { result?: unknown };
    return say({ ...pairState.parse(body.result), site });
  } catch (e) {
    console.error("pair:", e);
    return say(off);
  }
}

export async function POST(request: Request) {
  if (!sameSite(request)) return fail(403, "That request came from somewhere else.");
  const text = await readUpTo(request, MAX_SDP * 2);
  let body: unknown = null;
  try {
    body = JSON.parse(text ?? "null");
  } catch {
    // Falls through to the message below.
  }
  const read = pairAsk.safeParse(body);
  if (!read.success) return fail(400, "That request didn’t make sense. Reload the page and try again.");
  const ask = read.data;
  const site = meetingPlace();
  try {
    if (site) {
      const there = await forward(site, { method: "POST", body: JSON.stringify(ask) });
      return new Response(await there.text(), { status: there.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    const store = site === null ? pairs() : null;
    if (!store) return fail(503, "Phones can’t be connected on this copy of ReelStudio.");
    if (ask.do === "offer") {
      if (!taken.take(visitorOf(request), 60, 60 * 60_000)) return fail(429, "Too many codes for now. Try again in an hour.");
      return say({ code: await store.offer(ask.sdp) });
    }
    if (ask.do === "read") return say({ sdp: await store.read(ask.code) });
    if (ask.do === "wait") return say({ sdp: await store.answered(ask.code) });
    if (!(await store.answer(ask.code, ask.sdp))) return fail(409, "That code has been used or is too old. Scan the new one on your computer.");
    return say({ ok: true });
  } catch (e) {
    console.error("pair:", e);
    return fail(502, "Your phone couldn’t be connected. Try again in a minute.");
  }
}
