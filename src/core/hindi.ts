/** Hindi in Devanagari, read into Latin letters the way people type it. */

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
/** With a dot below. */
const DOTTED: Record<string, string> = { क: "q", ख: "kh", ग: "g", ज: "z", ड: "r", ढ: "rh", फ: "f" };
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "i", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ऑ: "o", ओ: "o", औ: "au", ऍ: "e", ऎ: "e", ऒ: "o",
};
const SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ॉ": "o", "ो": "o", "ौ": "au", "ॅ": "e", "ॆ": "e", "ॊ": "o",
};
const HALT = "्";
const DOT = "़";

export const inDevanagari = (text: string) => /[\u0900-\u097F]/.test(text);

function word(text: string): string {
  const letters = [...text.normalize("NFD")];
  const out: { text: string; consonant: boolean; bare: boolean }[] = [];
  for (let i = 0; i < letters.length; i++) {
    const c = letters[i];
    if (CONSONANTS[c]) {
      const dotted = letters[i + 1] === DOT;
      if (dotted) i++;
      const sound = (dotted && DOTTED[c]) || CONSONANTS[c];
      const next = letters[i + 1] ?? "";
      if (SIGNS[next]) {
        out.push({ text: sound + SIGNS[next], consonant: true, bare: false });
        i++;
      } else if (next === HALT) {
        out.push({ text: sound, consonant: true, bare: false });
        i++;
      } else out.push({ text: sound, consonant: true, bare: true });
    } else if (VOWELS[c]) out.push({ text: VOWELS[c], consonant: false, bare: false });
    else if (c === "ं" || c === "ँ") out.push({ text: "n", consonant: false, bare: false });
    else if (c === "ः") out.push({ text: "h", consonant: false, bare: false });
    else if (c >= "०" && c <= "९") out.push({ text: String(c.charCodeAt(0) - 0x0966), consonant: false, bare: false });
    else if (c !== DOT && c !== HALT && c !== "ऽ") out.push({ text: c === "।" ? "." : c, consonant: false, bare: false });
  }
  const last = out.findLastIndex((x) => /[a-z0-9]/.test(x.text));
  return out
    .map((x, i) => {
      if (!x.bare) return x.text;
      const before = out[i - 1];
      const after = out[i + 1];
      // The unwritten "a" is not said at the end of a word, nor between two sounded syllables: "karna", not "karana".
      const silent = (i === last && i > 0) || (i > 0 && before && /[aeiou]$|n$/.test(before.text + (before.bare ? "a" : "")) && after?.consonant && !after.bare && /[aeiou]$/.test(after.text));
      return silent ? x.text : `${x.text}a`;
    })
    .join("");
}

/** Leaves what is not Devanagari as it is. */
export const latin = (text: string) => text.replace(/[\u0900-\u097F]+/g, word);

/** What a word sounds like, so "नहीं", "nahi" and "nahin" come out alike. For comparing only. */
export const soundsLike = (text: string) =>
  latin(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ee|y$/g, "i")
    .replace(/oo/g, "u")
    .replace(/ck|c(?!h)|q/g, "k")
    .replace(/ai|ei/g, "e")
    .replace(/(.)\1+/g, "$1")
    .replace(/(?<=[aeiou])n$/, "");
