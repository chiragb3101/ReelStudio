import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";

/*
 * Posting to somebody's own Instagram through Meta's official API. It needs a Meta app that uses Facebook Login,
 * because only that kind may search Instagram's own songs, and an Instagram business or creator account with a Page.
 * What Meta gives us to act for a person stays in a sealed cookie their browser cannot read; nothing is stored here.
 */
const VERSION = "v27.0";
const GRAPH = `https://graph.facebook.com/${VERSION}`;
const UPLOAD = `https://rupload.facebook.com/ig-api-upload/${VERSION}`;
const SCOPES = "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement";

export const COOKIE = "instagram";
export const STATE = "instagram-state";

const app = () => ({ id: process.env.INSTAGRAM_APP_ID ?? "", secret: process.env.INSTAGRAM_APP_SECRET ?? "" });
export const canPost = () => Boolean(app().id && app().secret);

const account = z.object({ token: z.string().min(1), id: z.string().regex(/^\d+$/), name: z.string() });
export type Account = z.infer<typeof account>;

/** Meta says no in a way the person can do something about. */
export class InstagramError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const key = () => createHash("sha256").update(`instagram cookie ${app().secret}`).digest();

export function seal(value: Account): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal(text: string | undefined): Account | null {
  if (!text) return null;
  try {
    const all = Buffer.from(text, "base64url");
    const open = createDecipheriv("aes-256-gcm", key(), all.subarray(0, 12), { authTagLength: 16 });
    open.setAuthTag(all.subarray(12, 28));
    return account.parse(JSON.parse(Buffer.concat([open.update(all.subarray(28)), open.final()]).toString("utf8")));
  } catch {
    return null;
  }
}

const refusal = z.object({ error: z.object({ code: z.number().optional(), message: z.string().optional(), error_user_msg: z.string().optional() }) });

async function graph<T>(shape: z.ZodType<T>, path: string, params: Record<string, string>, token: string, signal: AbortSignal, method: "GET" | "POST" = "GET"): Promise<T> {
  const query = new URLSearchParams(params);
  const response = await fetch(method === "GET" ? `${GRAPH}${path}?${query}` : `${GRAPH}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(method === "POST" ? { body: query } : {}),
    signal,
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const said = refusal.safeParse(json).data?.error;
    console.error("instagram", path.replace(/\d+/g, "#"), response.status, said?.code, said?.message);
    if (said?.code === 190) throw new InstagramError(401, "Instagram signed you out. Connect it again.");
    throw new InstagramError(502, said?.error_user_msg ?? "Instagram didn't accept that. Try again in a minute, or download the video and post it yourself.");
  }
  return shape.parse(json);
}

export function loginPage(back: string, state: string): string {
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${new URLSearchParams({ client_id: app().id, redirect_uri: back, state, scope: SCOPES, response_type: "code" })}`;
}

const granted = z.object({ access_token: z.string() });
const pages = z.object({
  data: z.array(z.object({ instagram_business_account: z.object({ id: z.string(), username: z.string().optional() }).optional() })),
});

/** Turns the code Meta sends back into the account to post to. */
export async function signIn(code: string, back: string, signal: AbortSignal): Promise<Account> {
  const { id, secret } = app();
  const oauth = (params: Record<string, string>) =>
    graph(granted, "/oauth/access_token", { client_id: id, client_secret: secret, ...params }, "", signal, "POST");
  const short = await oauth({ code, redirect_uri: back });
  const long = await oauth({ grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
  const { data } = await graph(pages, "/me/accounts", { fields: "instagram_business_account{id,username}", limit: "50" }, long.access_token, signal);
  const found = data.find((p) => p.instagram_business_account)?.instagram_business_account;
  if (!found) throw new InstagramError(409, "No Instagram business or creator account is linked to your Facebook Page.");
  return { token: long.access_token, id: found.id, name: found.username ?? "your account" };
}

const songs = z.object({
  audio: z
    .array(z.object({ audio_id: z.string(), title: z.string().optional(), display_artist: z.string().optional(), on_platform_audio_preview_link: z.string().optional() }))
    .default([]),
});

/** Songs Instagram lets this account use. Without a search these are the ones that are trending. */
export async function findSongs(who: Account, search: string, signal: AbortSignal) {
  const { audio } = await graph(songs, "/ig_audio", { audio_type: "music", user_id: who.id, ...(search ? { search_query: search } : {}) }, who.token, signal);
  return audio.slice(0, 25).map((a) => ({
    id: a.audio_id,
    title: a.title ?? "Untitled",
    artist: a.display_artist ?? "",
    link: a.on_platform_audio_preview_link?.startsWith("https://") ? a.on_platform_audio_preview_link : null,
  }));
}

/** Announces a reel. Its file follows in pieces, see sendPiece. */
export async function announce(who: Account, post: { caption: string; song: string | null }, signal: AbortSignal): Promise<string> {
  const made = await graph(
    z.object({ id: z.string() }),
    `/${who.id}/media`,
    {
      media_type: "REELS",
      upload_type: "resumable",
      caption: post.caption,
      // The voice stays in front; the song plays under it.
      ...(post.song ? { audio_configuration: JSON.stringify({ audio_id: post.song, audio_volume: 25, video_volume: 100 }) } : {}),
    },
    who.token,
    signal,
    "POST",
  );
  return made.id;
}

export async function sendPiece(who: Account, upload: string, piece: ArrayBuffer, offset: number, total: number, signal: AbortSignal): Promise<void> {
  const response = await fetch(`${UPLOAD}/${upload}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${who.token}`, offset: String(offset), file_size: String(total), "Content-Type": "application/octet-stream" },
    body: piece,
    signal,
  });
  if (!response.ok) {
    console.error("instagram upload", response.status, (await response.text()).slice(0, 300));
    throw new InstagramError(502, "The video didn't reach Instagram. Try again, or download it and post it yourself.");
  }
}

/** Publishes once Instagram has finished preparing the file. Null while it has not. */
export async function publish(who: Account, upload: string, signal: AbortSignal): Promise<{ link: string | null } | null> {
  const { status_code } = await graph(z.object({ status_code: z.string() }), `/${upload}`, { fields: "status_code" }, who.token, signal);
  if (status_code === "IN_PROGRESS") return null;
  if (status_code !== "FINISHED") throw new InstagramError(502, "Instagram couldn't use the video. Try again, or download it and post it yourself.");
  const { id } = await graph(z.object({ id: z.string() }), `/${who.id}/media_publish`, { creation_id: upload }, who.token, signal, "POST");
  // It is out by now, so a missing link is no reason to say it failed.
  const seen = await graph(z.object({ permalink: z.string() }), `/${id}`, { fields: "permalink" }, who.token, signal).catch(() => null);
  return { link: seen?.permalink ?? null };
}
