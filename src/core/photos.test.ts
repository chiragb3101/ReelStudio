import { describe, expect, it } from "vitest";
import { MOST_STILL } from "./ai-contract";
import { asArt, sendable, shownIn, type Found } from "./photos";
import { pagesOf } from "./art";
import { mediaOf, newProject, newShot, photoCredits, wholePost } from "./project";
import type { Clip } from "./types";

const clip = (id: string): Clip => ({ id, kind: "picture", projectId: "p", blob: new Blob(), name: "", duration: 0, width: 1, height: 1, hasAudio: false, poster: null });
const found: Found[] = ["photo1", "photo2", "photo3"].map((name) => ({ name, what: "pawn", cut: true, clip: clip(name) }));

describe("photographs of a scene", () => {
  it("are kept only when the code shows them", () => {
    expect(shownIn('cutout("photo2",1,2,3)', found).map((p) => p.name)).toEqual(["photo2"]);
    expect(shownIn("rect(0,0,1,1)", found)).toEqual([]);
    expect(shownIn('print("photo" + i,1,2,3)', found)).toHaveLength(3);
    expect(shownIn("print(`photo${i}`,1,2,3)", found)).toHaveLength(3);
  });
  it("are sent on one page that the server accepts, however many there are", () => {
    expect(sendable((quality) => (quality > 0.5 ? "x".repeat(MOST_STILL + 1) : "small"))).toBe("small");
    expect(sendable(() => "x".repeat(MOST_STILL + 1))).toBeUndefined();
  });
  it("belong to the reel, so saving it keeps them", () => {
    const art = { code: "", sounds: [], speaks: false, line: "", layout: "scene" as const, ...asArt(found) };
    expect(mediaOf({ ...newProject(), shots: [{ ...newShot("Line"), art }] })).toEqual(expect.arrayContaining(["photo1", "photo2", "photo3"]));
  });
  it("name their makers under the reel, whatever else is written there", () => {
    const by = found.map((f, i) => (i ? { ...f, credit: "Asha Rao (CC BY 4.0)" } : f));
    const shot = { ...newShot("Line"), art: { code: "", sounds: [], speaks: false, line: "", layout: "scene" as const, ...asArt(by) } };
    const reel = { ...newProject(), shots: [shot], postText: "My post" };
    expect(photoCredits(reel)).toBe("Photos, cropped, from Wikimedia Commons: Asha Rao (CC BY 4.0). creativecommons.org/licenses/by/4.0");
    expect(wholePost(reel)).toMatch(/^My post\n\nPhotos, cropped/);
    expect(wholePost({ ...reel, shots: [] })).toBe("My post");
  });
});

describe("headlines in a scene", () => {
  it("are those of the pages a line stands on, without the name of the site", () => {
    expect(pagesOf({ sources: [{ title: "Steel falls again | The Paper", url: "https://www.paper.in/a" }, { title: "Steel falls again", url: "nonsense" }] })).toEqual([{ title: "Steel falls again", site: "paper.in" }]);
    expect(pagesOf({})).toEqual([]);
  });
});
