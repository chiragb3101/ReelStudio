import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { soundOf } from "./effects";
import { effect } from "./synth";
import { RECORDED } from "./types";

describe("sound effects", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("have a file for every recording", () => {
    for (const kind of RECORDED) expect(existsSync(`public/sounds/${kind}.mp3`), kind).toBe(true);
  });
  it("fall back to a composed one when a recording cannot be had", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await soundOf("cash")).toBe(effect("ding"));
    expect(await soundOf("whoosh")).toBe(effect("whoosh"));
  });
});
