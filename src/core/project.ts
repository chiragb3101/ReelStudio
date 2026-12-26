import type { Project, Shot } from "./types";

export function newId(): string {
  // randomUUID only exists on secure origins; a LAN address on a phone is not one.
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export function newShot(line = "", direction = ""): Shot {
  return {
    id: newId(),
    line,
    direction,
    clipId: null,
    trimStart: 0,
    trimEnd: 0,
    framing: "fill",
    focus: 0.5,
    card: false,
    captions: null,
  };
}

export function newProject(): Project {
  const now = Date.now();
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    step: "write",
    idea: "",
    tone: "direct",
    language: "en",
    shots: [],
    style: {
      captionsOn: true,
      look: "marker",
      accent: "#FFDC32",
      captionY: 0.7,
      captionScale: 1,
      punchIn: true,
    },
    cover: { shotId: null, time: 0, title: "", layout: "bottom" },
    postText: "",
  };
}

export function projectTitle(p: Project): string {
  const first = p.shots.find((s) => s.line.trim())?.line ?? p.idea;
  const text = first.trim().replace(/\s+/g, " ");
  if (!text) return "Untitled reel";
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
}

const WORDS_PER_SECOND = 2.6;

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function speakingSeconds(text: string): number {
  const words = countWords(text);
  return words === 0 ? 0 : Math.max(1, words / WORDS_PER_SECOND);
}

/**
 * Split pasted text into filmable shots: one per line if the writer used lines,
 * otherwise sentences grouped into takes of up to about 22 words.
 */
export function splitIntoLines(text: string): string[] {
  const rows = text
    .split(/\n+/)
    .map((r) => r.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (rows.length > 1) return rows;
  const only = rows[0];
  if (!only) return [];

  const sentences = only.match(/[^.!?।]+(?:[.!?।]+(?=\s|$)["')\]]*|$)|[.!?।]+\S*/gu) ?? [only];
  const merged: string[] = [];
  let joinNext = "";
  for (const s of sentences) {
    const piece = joinNext + s;
    joinNext = "";
    if (piece.trim()) merged.push(piece.trim());
  }

  const shots: string[] = [];
  for (const sentence of merged) {
    const last = shots[shots.length - 1];
    // The first sentence is the hook, so it always gets its own shot.
    if (last && shots.length > 1 && countWords(last) + countWords(sentence) <= 22) {
      shots[shots.length - 1] = `${last} ${sentence}`;
    } else {
      shots.push(sentence);
    }
  }
  return shots;
}
