import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as askAi } from "@/app/api/ai/route";
import { DELETE, GET, POST } from "@/app/api/voice/route";
import { CONSENT, PASSAGE, type Challenge, type CopiedVoice } from "@/core/ai-contract";
import { agreed, alone, wordsFrom } from "./elevenlabs";

let visitor = 0;
const headers = () => ({ origin: "https://reel.test", host: "reel.test", "x-real-ip": `voice${visitor}` });
const recording = new Blob([new Uint8Array(30_000)], { type: "audio/webm" });
const challenge = async () => ((await GET().json()) as { result: Challenge }).result;
const copy = (read: Challenge, sound: Blob = recording) => {
  const body = new FormData();
  body.set("recording", sound);
  body.set("challenge", JSON.stringify(read));
  return POST(new Request("https://reel.test/api/voice", { method: "POST", headers: headers(), body }));
};
const speak = (voice: CopiedVoice) =>
  askAi(
    new Request("https://reel.test/api/ai", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ task: "speak", line: "Hi you", ...voice }),
    }),
  );

type Handler = (path: string, method: string) => Response | undefined;
/** Stands in for ElevenLabs. `heard` is what its speech recognition reports. */
function elevenLabs(heard: string, over: Handler = () => undefined) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      const { pathname } = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push(`${method} ${pathname}`);
      const special = over(pathname, method);
      if (special) return special;
      if (pathname === "/v1/speech-to-text") return Response.json({ text: heard });
      if (pathname === "/v1/voices/add") return Response.json({ voice_id: "abc", requires_verification: false });
      return Response.json({ status: "ok" });
    }),
  );
  return calls;
}

beforeEach(() => {
  visitor++;
  vi.stubEnv("OPENROUTER_API_KEY", "test-key");
  vi.stubEnv("ELEVENLABS_API_KEY", "voice-key");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/api/voice", () => {
  it("is off without a key", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "");
    expect(GET().status).toBe(503);
  });

  it("copies a voice that read out the consent and today's words", async () => {
    const read = await challenge();
    const calls = elevenLabs(`${CONSENT} Today's words are ${read.words}.`);
    const response = await copy(read);
    const { result } = (await response.json()) as { result: CopiedVoice };
    expect(result.id).toBe("abc");
    expect(calls).toEqual(["POST /v1/speech-to-text", "POST /v1/voices/add"]);
  });

  it("copies nothing from a recording of somebody else", async () => {
    const calls = elevenLabs("Good evening, and welcome to my show.");
    expect((await copy(await challenge())).status).toBe(422);
    expect(calls).toEqual(["POST /v1/speech-to-text"]);
  });

  it("turns down words it did not hand out, or handed out long ago", async () => {
    const calls = elevenLabs(CONSENT);
    const read = await challenge();
    expect((await copy({ ...read, words: "my own words" })).status).toBe(403);
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000 });
    expect((await copy(read)).status).toBe(403);
    vi.useRealTimers();
    expect(calls).toEqual([]);
  });

  it("makes room by deleting the oldest copy of ours, never another voice", async () => {
    const read = await challenge();
    let full = true;
    const calls = elevenLabs(`${CONSENT} ${read.words}`, (path, method) => {
      if (path === "/v1/voices/add" && full) {
        full = false;
        return Response.json({ detail: { status: "voice_limit_reached" } }, { status: 400 });
      }
      if (path === "/v2/voices" && method === "GET") {
        return Response.json({ voices: [{ voice_id: "theirs", name: "Narrator" }, { voice_id: "old", name: "reelstudio-1" }] });
      }
    });
    expect((await copy(read)).status).toBe(200);
    expect(calls).toContain("DELETE /v1/voices/old");
    expect(calls).not.toContain("DELETE /v1/voices/theirs");
  });

  it("reads and deletes only voices it copied, and says when one is gone", async () => {
    const read = await challenge();
    elevenLabs(`${CONSENT} ${read.words}`);
    const { result: mine } = (await (await copy(read)).json()) as { result: CopiedVoice };
    const calls = elevenLabs("", (path) =>
      path.includes("/with-timestamps")
        ? Response.json({
            audio_base64: "AAAA",
            alignment: {
              characters: [..."Hi you"],
              character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.4, 0.5],
              character_end_times_seconds: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
            },
          })
        : undefined,
    );
    const said = (await (await speak(mine)).json()) as { result: unknown };
    expect(said.result).toEqual({
      audio: "AAAA",
      type: "audio/mpeg",
      words: [{ text: "Hi", start: 0, end: 0.2 }, { text: "you", start: 0.3, end: 0.6 }],
    });
    expect((await speak({ ...mine, id: "someone-else" })).status).toBe(410);
    const drop = (voice: CopiedVoice) =>
      DELETE(new Request("https://reel.test/api/voice", { method: "DELETE", headers: headers(), body: JSON.stringify(voice) }));
    expect((await drop({ ...mine, id: "someone-else" })).status).toBe(403);
    expect((await drop(mine)).status).toBe(200);
    expect(calls.filter((c) => c.includes("someone-else"))).toEqual([]);

    elevenLabs("", () => Response.json({ detail: { status: "voice_not_found" } }, { status: 404 }));
    expect((await speak(mine)).status).toBe(410);
  });
});

describe("voice helpers", () => {
  it("forgives one misheard word, not the missing consent", () => {
    expect(agreed("This is my own voice and I agree to a copy. River, copper, window, lemon, guard in", "river copper window lemon garden")).toBe(true);
    expect(agreed("river copper window lemon garden", "river copper window lemon garden")).toBe(false);
  });
  it("turns down other speech after the consent, and a second speaker", () => {
    const words = "river copper window lemon garden";
    const read = `${CONSENT} Today's words are ${words}. ${PASSAGE}`;
    expect(agreed(read, words)).toBe(true);
    expect(agreed(`${read} ${PASSAGE}`, words)).toBe(false);
    expect(agreed(`${CONSENT} ${words} ${"good evening everybody welcome back tonight ".repeat(5)}`, words)).toBe(false);
    const by = (speaker_id: string, n: number) => Array.from({ length: n }, () => ({ type: "word", speaker_id }));
    expect(alone([...by("a", 40), ...by("b", 1)])).toBe(true);
    expect(alone([...by("a", 40), ...by("b", 30)])).toBe(false);
  });
  it("copes without timings", () => expect(wordsFrom(null)).toEqual([]));
});

describe("stock voices", () => {
  const read = () =>
    askAi(new Request("https://reel.test/api/ai", { method: "POST", headers: headers(), body: JSON.stringify({ task: "voice", line: "Hi you", by: "sarah" }) }));

  it("come straight from ElevenLabs, with no other key", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const calls = elevenLabs("", (path) => (path.includes("/text-to-speech/") ? Response.json({ audio_base64: "QUJD", alignment: null }) : undefined));
    expect((await read()).status).toBe(200);
    expect(calls).toEqual(["POST /v1/text-to-speech/EXAVITQu4vr4xnSDxMaL/with-timestamps"]);
  });

  it("fall back to OpenRouter when the month's letters are used up", async () => {
    const calls = elevenLabs("", (path) => (path.includes("/text-to-speech/") ? Response.json({ detail: { status: "quota_exceeded" } }, { status: 401 }) : undefined));
    await read();
    expect(calls.at(-1)).toMatch(/audio\/speech$/);
  });
});
