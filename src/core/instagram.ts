import { call } from "./ai";
import { instagramDone, instagramSent, instagramSongs, instagramStatus, instagramUpload, type InstagramAsk, type InstagramSong, type InstagramStatus } from "./instagram-contract";
import { UserError } from "./media";

const PATH = "/api/instagram";
const ask = (request: InstagramAsk, signal?: AbortSignal): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(request),
  ...(signal ? { signal } : {}),
});

export const askStatus = (): Promise<InstagramStatus> => call(PATH, {}, instagramStatus);
export const disconnect = (): Promise<InstagramStatus> => call(PATH, { method: "DELETE" }, instagramStatus);

export async function trending(search: string, signal: AbortSignal): Promise<InstagramSong[]> {
  return (await call(PATH, ask({ do: "songs", search }, signal), instagramSongs)).songs;
}

/** Opens Meta's own page in another window, so the finished video here is not lost. Call it straight from a tap. */
export function connect(): Promise<InstagramStatus> {
  const window_ = window.open(`${PATH}/connect`, "instagram", "width=520,height=720");
  if (!window_) return Promise.reject(new UserError("Your browser blocked the Instagram window. Allow pop-ups here and try again."));
  return new Promise<InstagramStatus>((resolve, reject) => {
    const news = new BroadcastChannel("instagram");
    const end = (error: string | null) => {
      clearInterval(watch);
      news.close();
      if (error) reject(new UserError(error));
      else askStatus().then(resolve, reject);
    };
    news.onmessage = ({ data }: MessageEvent<{ error: string | null }>) => end(data.error);
    // Closed by hand: whether it worked shows in the answer.
    const watch = setInterval(() => window_.closed && end(null), 700);
  });
}

const PIECE = 4_000_000;
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason as Error)), { once: true });
  });

/** Sends the finished video and publishes it. Says how much has been sent, then null while Instagram prepares it. */
export async function post(video: Blob, caption: string, song: string | null, signal: AbortSignal, onProgress: (sent: number | null) => void): Promise<string | null> {
  onProgress(0);
  const { upload } = await call(PATH, ask({ do: "start", caption, song }, signal), instagramUpload);
  for (let offset = 0; offset < video.size; offset += PIECE) {
    const query = new URLSearchParams({ upload, offset: String(offset), total: String(video.size) });
    await call(`${PATH}?${query}`, { method: "PUT", body: video.slice(offset, offset + PIECE), signal }, instagramSent);
    onProgress(Math.min(1, (offset + PIECE) / video.size));
  }
  onProgress(null);
  for (let tries = 0; tries < 60; tries++) {
    const { done } = await call(PATH, ask({ do: "publish", upload }, signal), instagramDone);
    if (done) return done.link;
    await pause(5000, signal);
  }
  throw new UserError("Instagram is taking unusually long. Look at your profile in a few minutes before you try again.");
}
