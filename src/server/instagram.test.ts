import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { announce, canPost, findSongs, InstagramError, publish, seal, sendPiece, signIn, unseal } from "./instagram";

const WHO = { token: "tok", id: "17", name: "tara" };
const signal = new AbortController().signal;
/** Answers in order, as Meta would. */
function meta(...answers: [number, unknown][]) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const [status, body] = answers[calls.length - 1] ?? [500, {}];
    return Response.json(body, { status });
  });
  return calls;
}

beforeEach(() => {
  vi.stubEnv("INSTAGRAM_APP_ID", "1");
  vi.stubEnv("INSTAGRAM_APP_SECRET", "s");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the account cookie", () => {
  it("opens only what this server sealed, unchanged", () => {
    const sealed = seal(WHO);
    expect(sealed).not.toContain("tok");
    expect(unseal(sealed)).toEqual(WHO);
    const bytes = Buffer.from(sealed, "base64url");
    bytes[bytes.length - 1] ^= 1;
    expect(unseal(bytes.toString("base64url"))).toBeNull();
    vi.stubEnv("INSTAGRAM_APP_SECRET", "other");
    expect(unseal(sealed)).toBeNull();
    expect(unseal("nonsense")).toBeNull();
    expect(unseal(undefined)).toBeNull();
  });
  it("is off without an app", () => {
    vi.stubEnv("INSTAGRAM_APP_SECRET", "");
    expect(canPost()).toBe(false);
  });
});

describe("Instagram", () => {
  it("signs in to the account behind the first Page that has one", async () => {
    const calls = meta([200, { access_token: "short" }], [200, { access_token: "long" }], [200, { data: [{}, { instagram_business_account: { id: "17", username: "tara" } }] }]);
    expect(await signIn("code", "https://x.test/back", signal)).toEqual({ token: "long", id: "17", name: "tara" });
    expect(calls.map((c) => c.url).join(" ")).not.toContain("secret");
  });
  it("says so when no Page has an account", async () => {
    meta([200, { access_token: "short" }], [200, { access_token: "long" }], [200, { data: [] }]);
    await expect(signIn("code", "https://x.test/back", signal)).rejects.toMatchObject({ status: 409 });
  });
  it("lists what is trending without a search, and only links that are safe", async () => {
    const calls = meta([200, { audio: [{ audio_id: "9", title: "Song", display_artist: "A", on_platform_audio_preview_link: "javascript:alert(1)" }] }], [200, {}]);
    expect(await findSongs(WHO, "", signal)).toEqual([{ id: "9", title: "Song", artist: "A", link: null }]);
    expect(calls[0].url).not.toContain("search_query");
    expect(await findSongs(WHO, "kesariya", signal)).toEqual([]);
    expect(calls[1].url).toContain("search_query=kesariya");
  });
  it("posts a reel with its song, in pieces, once it is ready", async () => {
    const calls = meta([200, { id: "55" }], [200, {}], [200, { status_code: "IN_PROGRESS" }], [200, { status_code: "FINISHED" }], [200, { id: "77" }], [500, {}]);
    expect(await announce(WHO, { caption: "Hi", song: "9" }, signal)).toBe("55");
    const sent = calls[0].init.body as URLSearchParams;
    expect(sent.get("media_type")).toBe("REELS");
    expect(JSON.parse(sent.get("audio_configuration") ?? "")).toMatchObject({ audio_id: "9" });
    await sendPiece(WHO, "55", new ArrayBuffer(4), 8, 12, signal);
    expect(calls[1].init.headers).toMatchObject({ offset: "8", file_size: "12" });
    expect(await publish(WHO, "55", signal)).toBeNull();
    // It is out, even when the link cannot be fetched.
    expect(await publish(WHO, "55", signal)).toEqual({ link: null });
  });
  it("tells being signed out from being refused", async () => {
    meta([400, { error: { code: 190 } }], [400, { error: { code: 100, error_user_msg: "Caption too long" } }], [200, { status_code: "ERROR" }]);
    await expect(findSongs(WHO, "", signal)).rejects.toMatchObject({ status: 401 });
    await expect(announce(WHO, { caption: "", song: null }, signal)).rejects.toThrow("Caption too long");
    await expect(publish(WHO, "55", signal)).rejects.toBeInstanceOf(InstagramError);
  });
});
