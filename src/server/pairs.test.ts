import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/pair/route";
import { MemoryPairs, PAIR_MS } from "./pairs";

const SDP = "v=0 something long enough";
const ask = (body: unknown, origin = "https://reel.test") =>
  POST(new Request("https://reel.test/api/pair", { method: "POST", headers: { origin, host: "reel.test", "x-real-ip": "p" }, body: JSON.stringify(body) }));
const result = async (r: Response) => ((await r.json()) as { result: Record<string, unknown> }).result;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("pairing a phone", () => {
  it("takes one answer, and forgets after ten minutes", async () => {
    let now = 0;
    const store = new MemoryPairs(() => now);
    const code = await store.offer("offer");
    expect(code).toMatch(/^[\w-]{22}$/);
    expect(await store.read(code)).toBe("offer");
    expect(await store.answer(code, "mine")).toBe(true);
    expect(await store.answer(code, "a stranger's")).toBe(false);
    expect(await store.read(code)).toBeNull();
    expect(await store.answered(code)).toBe("mine");
    now = PAIR_MS + 1;
    expect(await store.answered(code)).toBeNull();
    expect(await store.answer("nobody", "x")).toBe(false);
  });

  it("passes an offer and its answer along, for this site only", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    expect(await result(await GET())).toMatchObject({ available: true, site: "" });
    expect((await ask({ do: "offer", sdp: SDP }, "https://evil.test")).status).toBe(403);
    expect((await ask({ do: "read", code: "short" })).status).toBe(400);
    expect((await ask({ do: "offer", sdp: "x".repeat(40_000) })).status).toBe(400);
    const { code } = await result(await ask({ do: "offer", sdp: SDP }));
    expect(await result(await ask({ do: "wait", code }))).toEqual({ sdp: null });
    expect(await result(await ask({ do: "read", code }))).toEqual({ sdp: SDP });
    expect((await ask({ do: "answer", code, sdp: SDP })).status).toBe(200);
    expect((await ask({ do: "answer", code, sdp: SDP })).status).toBe(409);
    expect(await result(await ask({ do: "wait", code }))).toEqual({ sdp: SDP });
  });

  it("is off where servers share nothing, and on somebody's computer unless they name a meeting place", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("VERCEL", "1");
    expect(await result(await GET())).toMatchObject({ available: false });
    expect((await ask({ do: "offer", sdp: SDP })).status).toBe(503);

    vi.stubEnv("VERCEL", "");
    vi.stubEnv("REELSTUDIO_LOCAL", "1");
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ result: { available: true, site: "", ice: [] } }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await result(await GET())).toMatchObject({ available: false });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv("REELSTUDIO_PHONE_URL", "https://reel.example/");
    expect(await result(await GET())).toMatchObject({ available: true, site: "https://reel.example" });
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://reel.example/api/pair");
  });
});
