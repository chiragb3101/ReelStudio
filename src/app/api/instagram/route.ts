import { cookies } from "next/headers";
import { instagramAsk } from "@/core/instagram-contract";
import { announce, canPost, COOKIE, findSongs, InstagramError, publish, sendPiece, unseal, type Account } from "@/server/instagram";
import { readUpTo, readUpToBytes } from "@/server/read";
import { fail, sameSite } from "@/server/visitor";

export const maxDuration = 60;

/** Vercel passes on 4.5 MB at most, so a video arrives in pieces. */
const MAX_PIECE = 4_200_000;
const MAX_VIDEO = 300_000_000;

const account = async () => (canPost() ? unseal((await cookies()).get(COOKIE)?.value) : null);

async function forAccount(request: Request, work: (who: Account, signal: AbortSignal) => Promise<unknown>): Promise<Response> {
  if (!sameSite(request)) return fail(403, "This only works from inside ReelStudio.");
  const who = await account();
  if (!who) return fail(401, "Connect Instagram first.");
  try {
    return Response.json({ result: await work(who, AbortSignal.any([request.signal, AbortSignal.timeout(50_000)])) });
  } catch (e) {
    if (e instanceof InstagramError) {
      if (e.status === 401) (await cookies()).delete({ name: COOKIE, path: "/api/instagram" });
      return fail(e.status, e.message);
    }
    console.error("instagram", e);
    return fail(502, "Instagram didn't answer. Try again in a minute.");
  }
}

export async function GET() {
  return Response.json({ result: { available: canPost(), name: (await account())?.name ?? null } }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const raw = await readUpTo(request, 20_000);
  let json: unknown = null;
  try {
    json = JSON.parse(raw ?? "");
  } catch {}
  const asked = instagramAsk.safeParse(json);
  if (!asked.success) return fail(400, "Shorten the post text and try again. Instagram takes 2,200 letters.");
  const { data } = asked;
  return forAccount(request, async (who, signal) => {
    if (data.do === "songs") return { songs: await findSongs(who, data.search, signal) };
    if (data.do === "start") return { upload: await announce(who, data, signal) };
    return { done: await publish(who, data.upload, signal) };
  });
}

export async function PUT(request: Request) {
  const query = new URL(request.url).searchParams;
  const [upload, offset, total] = [query.get("upload") ?? "", Number(query.get("offset")), Number(query.get("total"))];
  if (!/^\d+$/.test(upload) || !Number.isInteger(offset) || !Number.isInteger(total) || offset < 0 || offset >= total || total > MAX_VIDEO) {
    return fail(400, "That video can't be sent. Download it and post it yourself.");
  }
  const piece = await readUpToBytes(request, MAX_PIECE);
  if (!piece || offset + piece.byteLength > total) return fail(413, "That video can't be sent. Download it and post it yourself.");
  return forAccount(request, async (who, signal) => {
    await sendPiece(who, upload, piece.buffer, offset, total, signal);
    return { sent: true };
  });
}

export async function DELETE(request: Request) {
  if (!sameSite(request)) return fail(403, "This only works from inside ReelStudio.");
  (await cookies()).delete({ name: COOKIE, path: "/api/instagram" });
  return Response.json({ result: { available: canPost(), name: null } });
}
