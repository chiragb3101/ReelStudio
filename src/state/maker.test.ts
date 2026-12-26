import { describe, expect, it } from "vitest";
import { newShot } from "@/core/project";
import type { Asset, Clip, Shot } from "@/core/types";
import { place } from "./maker";

const picture = { id: "p", kind: "picture", width: 390, height: 844 } as Clip;
const clips = new Map([["p", picture]]);
const app: Asset = { id: "app", name: "Your app", why: "", clipId: "p" };
const shot = (role: Shot["role"], more: Partial<Shot> = {}): Shot => ({ ...newShot("Line"), role, ...more });

describe("place", () => {
  it("takes the place of something the plan wished for", () => {
    const wish: Asset = { id: "wish", name: "A chart", why: "", clipId: null };
    const shots = [shot("camera"), shot("camera"), shot("asset", { asset: "wish" })];
    const assets = [app, wish];
    place(shots, assets, [app], clips);
    expect(shots.map((s) => s.picture ?? null)).toEqual([null, null, "p"]);
    expect(assets).toEqual([app]);
  });
  it("otherwise goes in the middle, never over a take", () => {
    const shots = [shot("camera"), shot("camera", { clipId: "take" }), shot("graphic")];
    place(shots, [app], [app], clips);
    expect(shots[1]).toMatchObject({ role: "camera", clipId: "take" });
    expect(shots[2]).toMatchObject({ role: "asset", asset: "app", picture: "p" });
  });
  it("leaves one that is already shown", () => {
    const shots = [shot("camera"), shot("asset", { asset: "app", picture: "p" }), shot("camera")];
    place(shots, [app], [app], clips);
    expect(shots[2].role).toBe("camera");
  });
});
