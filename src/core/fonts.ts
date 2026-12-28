import type { Lettering } from "./types";

const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215";
const MORE = "U+0100-02BA, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C0";
/** The rupee sign lives with the Devanagari letters. */
const HINDI = "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF";

/** Every face a reel may be set in. The page and the stage load the same files, so both draw the same letters. */
export const FACES = [
  { family: "Barlow Condensed", file: "condensed", weight: "700", range: LATIN },
  { family: "Barlow Condensed", file: "condensed-ext", weight: "700", range: MORE },
  { family: "Khand", file: "khand", weight: "700", range: HINDI },
  { family: "Baloo 2", file: "round", weight: "800", range: LATIN },
  { family: "Baloo 2", file: "round-hi", weight: "800", range: HINDI },
  { family: "Rozha One", file: "serif", weight: "400", range: LATIN },
  { family: "Rozha One", file: "serif-hi", weight: "400", range: HINDI },
  // For headlines that mix voices: heavy capitals, and italics under a marker.
  { family: "Anton", file: "poster", weight: "400", range: LATIN },
  { family: "Playfair Italic", file: "accent", weight: "800", range: LATIN },
] as const;
export const BODY = { family: "DM Sans", file: "body", weight: "100 1000", range: LATIN } as const;

export const LETTERS: Record<Lettering, { css: string; weight: number }> = {
  condensed: { css: `"Barlow Condensed", Khand, "Arial Narrow", "Noto Sans", sans-serif`, weight: 700 },
  round: { css: `"Baloo 2", "Noto Sans", sans-serif`, weight: 800 },
  serif: { css: `"Rozha One", "Noto Serif", serif`, weight: 400 },
};

const files = new Map<string, Promise<ArrayBuffer>>();
/** The bytes of a face, fetched once. */
export function fontFile(file: string): Promise<ArrayBuffer> {
  let found = files.get(file);
  if (!found) {
    found = fetch(`/fonts/${file}.woff2`).then((r) => {
      if (!r.ok) throw new Error(`font ${file}: ${r.status}`);
      return r.arrayBuffer();
    });
    found.catch(() => files.delete(file));
    files.set(file, found);
  }
  return found;
}

let loaded: Promise<unknown> | null = null;
/** Canvas silently substitutes a font that has not loaded, so wait for them. */
export function loadFonts(): Promise<unknown> {
  loaded ??= Promise.all(
    [...FACES, BODY].map(async (f) => {
      const face = new FontFace(f.family, await fontFile(f.file), { weight: f.weight, unicodeRange: f.range });
      document.fonts.add(await face.load());
    }),
  ).catch(() => {
    // A substitute letter is better than no reel; the next call tries again.
    loaded = null;
  });
  return loaded;
}
