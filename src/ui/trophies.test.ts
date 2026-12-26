import { beforeEach, describe, expect, it, vi } from "vitest";
import { addFinished, finishedReels, milestone } from "./trophies";

describe("trophies", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
  });

  it("counts a reel once however often it is exported", () => {
    expect(addFinished("a")).toBe(1);
    expect(addFinished("a")).toBe(1);
    expect(addFinished("b")).toBe(2);
    expect(finishedReels()).toEqual(["a", "b"]);
  });

  it("survives damaged or blocked storage", () => {
    localStorage.setItem("reelstudio-finished", "{nope");
    expect(finishedReels()).toEqual([]);
    vi.stubGlobal("localStorage", undefined);
    expect(finishedReels()).toEqual([]);
    expect(addFinished("a")).toBe(1);
    expect(finishedReels()).toEqual(["a"]);
  });

  it("always has a next milestone", () => {
    expect(milestone(0)).toEqual({ from: 0, next: 1 });
    expect(milestone(1)).toEqual({ from: 1, next: 3 });
    expect(milestone(9)).toEqual({ from: 5, next: 10 });
    expect(milestone(100)).toEqual({ from: 100, next: 200 });
    expect(milestone(250)).toEqual({ from: 200, next: 300 });
  });
});
