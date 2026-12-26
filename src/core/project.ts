import type { Clip, Project, Shot, VoiceName } from "./types";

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

/** The same reel under a new identity, sharing nothing in storage with the original. */
export function copyReel(p: Project, footage: Iterable<Clip>): { project: Project; clips: Clip[] } {
  const id = newId();
  const ids = new Map<string, string>();
  const clips = [...footage].map((c) => {
    const copy = { ...c, id: newId(), projectId: id };
    ids.set(c.id, copy.id);
    return copy;
  });
  const moved = (old: string | null | undefined) => (old && ids.get(old)) || null;
  const shots = p.shots.map((s) => {
    const voice = moved(s.voice?.clipId);
    return {
      ...s,
      clipId: moved(s.clipId),
      picture: moved(s.picture),
      voice: s.voice && voice ? { ...s.voice, clipId: voice } : null,
    };
  });
  return { project: { ...p, id, shots }, clips };
}

/** Every stored file a shot uses. */
export function mediaOf(s: Shot): string[] {
  return [s.clipId, s.voice?.clipId, s.picture].filter((id) => !!id) as string[];
}

/** The same shot without files that are not there. */
export function withoutLost(s: Shot, there: { has: (id: string) => boolean }): Shot {
  const next = { ...s };
  if (s.clipId && !there.has(s.clipId)) Object.assign(next, { clipId: null, trimStart: 0, trimEnd: 0, captions: null });
  if (s.voice && !there.has(s.voice.clipId)) next.voice = null;
  if (s.picture && !there.has(s.picture)) next.picture = null;
  return next;
}

/** The app has something to show for this shot, or a picture on its way. */
export function hasScene(s: Shot): boolean {
  return !!(s.graphic || s.picture || s.voice || s.pictureIdea);
}

/** In the reel: has footage, a made scene, or stands as a text card. */
export function isFilmed(s: Shot): boolean {
  return !!s.clipId || (!!s.line.trim() && (s.card || hasScene(s)));
}

export const voiceOf = (p: Project): VoiceName => p.voice ?? "sarah";

/** A made scene that should be read out but is not, or no longer says what is written. */
export function needsVoice(s: Shot, by: VoiceName): boolean {
  const heard = hasScene(s) && (!s.clipId || s.voiceOver);
  return !!heard && !!s.line.trim() && (s.voice?.line !== s.line || s.voice.by !== by);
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
    cover: { shotId: null, time: 0, title: null, layout: "bottom" },
    postText: null,
  };
}

export function projectTitle(p: Project): string {
  const first = p.shots.find((s) => s.line.trim())?.line ?? p.idea;
  const text = first.trim().replace(/\s+/g, " ");
  if (!text) return "Untitled reel";
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
}

/** The opening line, short enough to read on a cover. */
export function coverTitle(p: Project): string {
  if (p.cover.title !== null) return p.cover.title;
  const hook = (p.shots.find((s) => s.line.trim())?.line ?? "").trim();
  const words = hook.split(/\s+/);
  if (words.length <= 9) return hook.replace(/[.,;:]$/, "");
  const clause = hook.split(/[,;:—.!?]/)[0].trim();
  return countWords(clause) >= 3 && countWords(clause) <= 9 ? clause : words.slice(0, 8).join(" ");
}

/** Post text to start from: the person's own script. */
export function postText(p: Project): string {
  if (p.postText !== null) return p.postText;
  return p.shots
    .map((s) => s.line.trim())
    .filter(Boolean)
    .join("\n\n");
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

  const sentences = only.split(/(?<=[.!?।]["')\]”’]*)\s+/u);
  const shots: string[] = [];
  for (const sentence of sentences) {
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
