import { describe, expect, it } from "vitest";
import { pickPages } from "./commons";

const page = (index: number, title: string, License = "cc0", more: Partial<{ width: number; height: number; thumburl: string; extmetadata: Record<string, { value: string }> }> = {}) => ({
  index, title: `File:${title}.jpg`,
  imageinfo: [{ thumburl: `https://upload.wikimedia.org/${index}.jpg`, width: 1600, height: 1200, extmetadata: { License: { value: License } }, ...more }],
});
const picked = (pages: ReturnType<typeof page>[], what: string) => pickPages(pages, what).map(({ url }) => Number(/(\d+)\.jpg/.exec(url)?.[1]));

describe("photographs from Commons", () => {
  it("are only ones that may be used in any reel", () => {
    const all = ["cc-by-sa-4.0", "cc0", "pd", "", "cc-by-nc-2.0", "fal"].map((l, i) => page(i + 1, "Typewriter", l));
    expect(picked(all, "typewriter")).toEqual([2, 3]);
  });
  it("name their maker when the licence asks for it, and are left out when nobody knows them", () => {
    const by = (Artist?: string) => page(1, "Typewriter", "cc-by-4.0", { extmetadata: { License: { value: "cc-by-4.0" }, ...(Artist ? { Artist: { value: Artist } } : {}) } });
    expect(pickPages([by('<a href="//x.org">Asha &amp; Co</a> <span style="display: none;">Unknown</span>')], "typewriter")).toEqual([{ url: "https://upload.wikimedia.org/1.jpg", credit: "Asha & Co (CC BY 4.0)" }]);
    expect(pickPages([by()], "typewriter")).toEqual([]);
  });
  it("may be called something else in an article about the thing", () => {
    expect(pickPages([page(1, "Hoogovens")], "steel mill")).toEqual([]);
    expect(pickPages([page(1, "Hoogovens")], "steel mill", false)).toHaveLength(1);
  });
  it("are of the thing itself, and nothing unfit", () => {
    expect(picked([page(1, "Office in Berlin"), page(2, "Typewriter advert"), page(3, "Naked man with typewriter"), page(4, "Old typewriters")], "typewriter")).toEqual([4]);
  });
  it("may be of printed matter when that was asked for", () => {
    expect(picked([page(1, "Old newspaper on a table"), page(2, "Newspaper map")], "newspaper")).toEqual([1]);
  });
  it("put those that match every word first", () => {
    expect(picked([page(1, "Piece of cake"), page(2, "Chess piece")], "chess piece")).toEqual([2, 1]);
  });
  it("are large enough and come from Commons", () => {
    expect(picked([page(1, "Lamp", "cc0", { width: 300 }), page(2, "Lamp", "cc0", { thumburl: "https://example.org/2.jpg" }), page(3, "Lamp", "cc0", { width: 4000, height: 700 }), page(4, "Lamp", "cc0", { thumburl: "https://thumb.wikimedia.org/4.jpg" })], "lamp")).toEqual([4]);
  });
});
