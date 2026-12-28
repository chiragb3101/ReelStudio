import type { Brief, Clip, Hook, MadeVoice, Project, Shot, Writing } from "./types";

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
      ...(s.art?.photos ? { art: { ...s.art, photos: s.art.photos.flatMap((p) => { const clipId = moved(p.clipId); return clipId ? { ...p, clipId } : []; }) } } : {}),
      voice: s.voice && voice ? { ...s.voice, clipId: voice } : null,
    };
  });
  const brief = p.brief && { ...p.brief, assets: p.brief.assets.map((a) => ({ ...a, clipId: moved(a.clipId) })) };
  const music = p.music && { ...p.music, clipId: moved(p.music.clipId), ...(p.music.tracks ? { tracks: p.music.tracks.flatMap((id) => moved(id) ?? []) } : {}) };
  return { project: { ...p, id, shots, ...(brief ? { brief } : {}), ...(music ? { music } : {}) }, clips };
}

/** Every stored file a reel uses, in its shots or waiting to be put in one. */
export function mediaOf(p: Pick<Project, "shots" | "brief" | "music">): string[] {
  return [
    p.music?.clipId,
    ...(p.music?.tracks ?? []),
    ...p.shots.flatMap((s) => [s.clipId, s.voice?.clipId, s.picture, ...(s.art?.photos?.map((a) => a.clipId) ?? [])]),
    ...(p.brief?.assets.map((a) => a.clipId) ?? []),
  ].filter((id) => !!id) as string[];
}

/** The same shot without files that are not there. */
export function withoutLost(s: Shot, there: { has: (id: string) => boolean }): Shot {
  const next = { ...s };
  if (s.clipId && !there.has(s.clipId)) Object.assign(next, { clipId: null, trimStart: 0, trimEnd: 0, captions: null });
  if (s.voice && !there.has(s.voice.clipId)) next.voice = null;
  if (s.picture && !there.has(s.picture)) next.picture = null;
  if (s.art?.photos?.some((p) => !there.has(p.clipId))) next.art = { ...s.art, photos: s.art.photos.filter((p) => there.has(p.clipId)) };
  return next;
}

/** There is something to show for this shot without footage, or a picture on its way. */
export function hasScene(s: Shot): boolean {
  // These wait for the person; what was planned to go over them is not a scene by itself.
  if (s.role === "camera") return false;
  if (s.role === "asset") return !!s.picture;
  return !!(s.graphic || s.picture || s.voice || s.pictureIdea);
}

/** Heard through a separate voice, not through its own footage. */
const isVoiced = (s: Shot) => (s.clipId ? !!s.voiceOver : hasScene(s));

/** In the reel and nothing left to do: footage, a scene with its voice, or a text card. */
export function isFilmed(s: Shot): boolean {
  if (s.role && isVoiced(s) && !s.card) return s.voice?.line === s.line;
  return !!s.clipId || (!!s.line.trim() && (s.card || hasScene(s)));
}

export const voiceOf = (p: Project): MadeVoice => p.voice ?? "sarah";

/** Should be read out but is not, or no longer says what is written. */
export function needsVoice(s: Shot, by: MadeVoice): boolean {
  if (!isVoiced(s) || !s.line.trim()) return false;
  return s.voice?.line !== s.line || (s.voice.by !== "me" && s.voice.by !== by);
}

/** Every written line has been approved as it now stands, and has its shot planned. */
export function isApproved(shots: readonly Shot[]): boolean {
  const written = shots.filter((s) => s.line.trim());
  return written.length > 0 && written.every((s) => s.planned === s.line);
}

export const newBrief = (): Brief => ({ about: "", questions: [], assets: [], at: 0, chat: [] });

/** Where Write opens. Reels from before there was an outline have only their questions and their script. */
export function writingAt(p: Pick<Project, "brief" | "shots">): Writing {
  const { brief } = p;
  const asked = !!brief && brief.questions.length + brief.assets.length > 0;
  const view = brief?.view;
  const there = { idea: true, questions: asked, outline: !!brief?.outline, hook: !!brief?.outline || p.shots.length > 0, script: true };
  if (view && there[view]) return view;
  if (p.shots.length) return "script";
  return asked && brief.at >= 0 ? "questions" : "idea";
}

/** What hooks are written for. When it changes, those on offer no longer fit. */
export const hooksFor = (p: Pick<Project, "language" | "faceless" | "brief">) =>
  JSON.stringify([p.language, !!p.faceless, p.brief?.outline?.beats.map((b) => [b.what, b.answer])]);

/** Both sides of one exchange in the chat. */
export const talked = (brief: Brief | undefined, ask: string, reply: string): Brief => ({
  ...(brief ?? newBrief()),
  chat: [...(brief?.chat ?? []), ...(ask ? [{ from: "you" as const, text: ask }] : []), { from: "app" as const, text: reply }].slice(-60),
});

/** Another wording in place of one line. A figure taken from another line brings that line's source along. */
export function reworded(shots: readonly Shot[], id: string, text: string): Shot[] {
  const line = text.trim();
  const numbers = new Set(figures(line).split(" ").filter(Boolean));
  const from = shots.flatMap((s) => (figures(s.line).split(" ").some((n) => numbers.has(n)) ? (s.sources ?? []) : []));
  const sources = from.filter((s, at) => from.findIndex((x) => x.url === s.url) === at).slice(0, 6);
  return shots.map((s) => (s.id === id ? { ...s, line, sources } : s));
}

/** The first picture of a hook belongs to its line. */
export const opens = (hook: Pick<Hook, "line" | "seen" | "see">): Pick<Shot, "opening"> =>
  hook.see.trim() ? { opening: { line: hook.line.trim(), seen: hook.seen, see: hook.see.trim().slice(0, 300), sound: "" } } : {};

export const plainWords = (title: string) => ({ kind: "words" as const, title, items: [], prefix: "", suffix: "" });

const spoken = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** How much of the shorter line is in the other one, from 0 to 1. */
export function alike(a: string, b: string): number {
  const [one, two] = [new Set(spoken(a)), new Set(spoken(b))];
  return [...one].filter((w) => two.has(w)).length / Math.max(1, Math.min(one.size, two.size));
}

/** Files only the person could make again: their footage and their own voice. Things they were asked for stay in the brief. */
export function ownTakes(p: Pick<Project, "shots" | "brief">): string[] {
  const asked = new Set(p.brief?.assets.map((a) => a.clipId));
  return p.shots
    .flatMap((s) => [s.clipId, s.voice?.by === "me" ? s.voice.clipId : null])
    .filter((id): id is string => !!id && !asked.has(id));
}

/** The numbers a line states. When they change, its source may no longer back it. */
export const figures = (line: string) => (line.match(/\d+/g) ?? []).join(" ");

/** New wording laid over the shots there are, so an unchanged or reworded line keeps its footage. */
export function relined(shots: readonly Shot[], lines: readonly Pick<Shot, "line" | "sources">[]): Shot[] {
  const left = new Set(shots);
  const same = lines.map(({ line }) => {
    const shot = [...left].find((s) => s.line.trim() === line.trim());
    if (shot) left.delete(shot);
    return shot;
  });
  return lines.map((l, i) => {
    let shot = same[i];
    if (!shot) {
      const near = [...left].map((s) => ({ s, score: alike(s.line, l.line) })).sort((a, b) => b.score - a.score)[0];
      const here = shots[i];
      if (near && near.score >= 0.5) shot = near.s;
      // A take never moves under a line that says something else.
      else if (here && left.has(here) && !here.clipId && !here.voice) shot = here;
      if (shot) left.delete(shot);
    }
    return { ...(shot ?? newShot()), ...l };
  });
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

/** Who took the photographs in this reel, where their licence asks for it. Belongs under the reel, whatever else is there. */
export function photoCredits(p: Project): string {
  const names = [...new Set(p.shots.flatMap((s) => s.art?.photos?.flatMap((a) => a.credit ?? []) ?? []))];
  if (!names.length) return "";
  const versions = [...new Set(names.flatMap((n) => /CC BY (\d\.\d)/.exec(n)?.[1] ?? []))];
  return `Photos, cropped, from Wikimedia Commons: ${names.join(", ")}. ${versions.map((v) => `creativecommons.org/licenses/by/${v}`).join(" ")}`;
}

/** What goes under the reel: the person's text, then the credits their photographs need. */
export const wholePost = (p: Project) => [postText(p).trim(), photoCredits(p)].filter(Boolean).join("\n\n");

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
