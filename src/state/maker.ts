import { useCallback, useEffect, useRef, useState } from "react";
import { askAi, keepVoice, myVoice, VoiceGone } from "@/core/ai";
import type { ACCENT_NAMES, AiResult } from "@/core/ai-contract";
import { normal, tokenize, withScriptSpelling } from "@/core/captions";
import { openingOf } from "@/core/hooks";
import { tidyGraphic } from "@/core/graphics";
import { TEMPO } from "@/core/synth";
import { estimateCaptions } from "@/core/listen";
import { importPicture, importVoice, UserError } from "@/core/media";
import { aboutOf, myProfile } from "@/core/profile";
import { hooksFor, isFilmed, needsVoice, newBrief, newId, opens, ownTakes, plainWords, relined, talked, voiceOf } from "@/core/project";
import { BED_VOLUME, CAPTIONS_FOR, DEFAULT_SETUP } from "@/core/setup";
import type { Asset, Clip, Graphic, Hook, MadeVoice, Outline, Project, Shot } from "@/core/types";
import { shows, useStudio, type Studio } from "./studio";

export const ACCENTS: Record<(typeof ACCENT_NAMES)[number], string> = {
  yellow: "#FFDC32",
  amber: "#F5B324",
  green: "#7CF29C",
  blue: "#7FD4FF",
  pink: "#FF9BC2",
};

const POOL = 3;

export type Making =
  | { stage: "asking" }
  | { stage: "outline" }
  | { stage: "hooks" }
  | { stage: "writing" }
  | { stage: "planning" }
  /** Voices and pictures, by what is finished. */
  | { stage: "making"; done: number; total: number };

type Planned = AiResult<"plan">["shots"][number];

function asGraphic(g: Planned["graphic"]): Graphic | null {
  return g.kind === "none" ? null : tidyGraphic({ ...g, kind: g.kind });
}

/** Lay the plan over a shot. What the person already filmed, said or added stays. */
function dress(shot: Shot, made: Planned, assets: Asset[], clips: ReadonlyMap<string, Clip>, faceless = false): Shot {
  // A take of their own makes it a camera shot, unless it was put there as something to show.
  const own = shot.clipId || shot.voice || shot.picture;
  // Without a camera, the only thing to wait for is what they already gave.
  const there = made.role === "asset" && assets.some((a) => a.id === made.asset && a.clipId);
  const role = own ? (shot.role ?? "camera") : faceless && !there ? "graphic" : made.role;
  const graphic = asGraphic(made.graphic);
  const spell = (text: string) => tokenize(text).map(normal).join(" ");
  // Over footage the captions already say the line.
  const echo = role !== "graphic" && graphic?.kind === "words" && spell(graphic.title) === spell(shot.line);
  const next: Shot = {
    ...shot,
    role,
    angle: made.angle,
    planned: shot.line,
    // A note they wrote before there was a plan is theirs.
    direction: shot.planned === undefined && shot.direction ? shot.direction : made.direction.trim(),
    graphic: echo ? null : graphic,
    emphasis: made.emphasis.slice(0, 4),
    transition: made.transition,
    pictureIdea: made.picture,
    layout: made.layout,
    visual: made.visual.trim(),
    energy: made.energy,
    photos: made.photos,
    card: false,
  };
  if (role === "graphic" && !next.graphic) next.graphic = plainWords(shot.line);
  if (role !== "asset") return next;
  let asset = assets.find((a) => a.id === (shot.asset ?? made.asset));
  if (!asset) {
    // The plan wants something nobody mentioned yet, so it becomes one more thing to ask for.
    asset = { id: newId(), name: made.direction.trim() || "Something to show", why: "", clipId: null };
    assets.push(asset);
  }
  const clip = asset.clipId ? clips.get(asset.clipId) : undefined;
  return { ...next, asset: asset.id, ...(clip && !shot.clipId && !shot.picture ? shows(clip, !!asset.speaks) : {}) };
}

/** What the person added when asked is always in the reel, even if the plan forgot it. Changes both lists. */
export function place(shots: Shot[], assets: Asset[], asked: readonly Asset[], clips: ReadonlyMap<string, Clip>) {
  for (const asset of asked) {
    const clip = asset.clipId ? clips.get(asset.clipId) : undefined;
    if (!clip || shots.some((s) => s.asset === asset.id)) continue;
    const free = (s: Shot) => !!s.line.trim() && !s.clipId && !s.voice && !s.picture;
    // A wish of the plan's own for something to show, or else the free shot nearest the middle.
    const invented = shots.findIndex((s) => free(s) && s.role === "asset" && !asked.some((a) => a.id === s.asset));
    const middle = (shots.length - 1) / 2;
    const spare = shots
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => i > 0 && free(s) && s.role !== "asset")
      .sort((a, b) => Math.abs(a.i - middle) - Math.abs(b.i - middle))[0]?.i;
    const i = invented >= 0 ? invented : spare;
    if (i === undefined) continue;
    const old = assets.findIndex((a) => a.id === shots[i].asset);
    if (old >= 0) assets.splice(old, 1);
    const { graphic } = shots[i];
    shots[i] = {
      ...shots[i],
      role: "asset",
      asset: asset.id,
      direction: asset.name,
      graphic: graphic?.kind === "words" ? null : graphic,
      ...shows(clip, !!asset.speaks),
    };
  }
}

function checked(p: Project) {
  const lines = p.shots.filter((s) => s.line.trim());
  if (lines.length > 20) throw new UserError("That's more than 20 lines. Remove some, then try again.");
  if (lines.some((s) => s.line.trim().length > 600)) {
    throw new UserError("One of your lines is over 600 characters. Split it, then try again.");
  }
  if (p.idea.trim().length > 4000) throw new UserError("Shorten your idea to 4,000 characters first.");
  return lines;
}

const listed = (p: Project) =>
  (p.brief?.assets ?? []).slice(0, 12).map((a) => ({ id: a.id, name: a.name.slice(0, 200), have: !!a.clipId }));

/** What only the person can know, before anything is written. */
async function question(studio: Studio, signal: AbortSignal) {
  const { id, idea, tone, language: lang, launch } = studio.peek();
  const made = await askAi({ task: "questions", idea, tone, lang, about: aboutOf(myProfile()), launch: !!launch }, signal);
  signal.throwIfAborted();
  if (!studio.isOpen(id)) return;
  studio.update((p) => ({
    brief: {
      ...newBrief(),
      about: idea.trim(),
      view: "questions" as const,
      chat: p.brief?.chat ?? [],
      questions: made.questions.map((q) => ({ ...q, answer: "" })),
      // Something they added for an earlier version of the idea is still theirs.
      assets: [
        ...(p.brief?.assets.filter((a) => a.clipId) ?? []),
        ...made.assets.map((a) => ({ id: newId(), name: a.name.trim().slice(0, 200), why: a.why.trim(), clipId: null })),
      ],
    },
  }));
}

const answered = (p: Project) =>
  (p.brief?.questions ?? []).filter((q) => q.answer.trim()).map((q) => ({ question: q.text.slice(0, 300), answer: q.answer.trim().slice(0, 1000) }));
const lately = (p: Project) => (p.brief?.chat ?? []).slice(-8).map((m) => ({ ...m, text: m.text.slice(0, 1000) }));
/** A beat nobody wrote anything in says nothing. */
const beaten = (o: Outline | undefined): Outline | null => (o ? { angle: o.angle, format: o.format, beats: o.beats.map((b) => ({ ...b, what: b.what.trim().slice(0, 1200), answer: b.answer.trim().slice(0, 1000) })) } : null);

/** What happens in the video, beat by beat, or the outline there is changed the way `ask` says. */
async function outline(studio: Studio, ask: string, signal: AbortSignal) {
  const p = studio.peek();
  checked({ ...p, shots: [] });
  const now = ask ? beaten(p.brief?.outline) : null;
  const { reply, ...made } = await askAi(
    {
      task: "outline", idea: p.idea, tone: p.tone, lang: p.language, faceless: !!p.faceless, about: aboutOf(myProfile()), launch: !!p.launch,
      answers: answered(p), assets: listed(p), now, ask, chat: lately(p),
    },
    signal,
  );
  signal.throwIfAborted();
  if (!studio.isOpen(p.id)) return;
  studio.update(({ brief }) => ({
    brief: {
      ...talked(brief, ask, reply || (ask ? "Done." : "Here is how I would tell it.")),
      view: "outline",
      outline: {
        ...made,
        // An answer stays with the question it was given to.
        beats: made.beats.map((b) => ({ ...b, answer: (b.missing && brief?.outline?.beats.find((o) => o.part === b.part && o.missing === b.missing)?.answer) || "" })),
      },
    },
  }));
}

/** First lines to choose from. */
async function hooks(studio: Studio, ask: string, signal: AbortSignal) {
  const p = studio.peek();
  const { openings } = await askAi(
    {
      task: "openings", part: "opening", idea: p.idea.trim().slice(0, 4000), tone: p.tone, lang: p.language, faceless: !!p.faceless, about: aboutOf(myProfile()),
      // An older reel has no outline: its script says what it is about.
      script: p.brief?.outline ? [] : p.shots.map((s) => s.line.trim().slice(0, 600)).filter(Boolean).slice(0, 20), outline: beaten(p.brief?.outline), ask,
    },
    signal,
  );
  signal.throwIfAborted();
  if (!studio.isOpen(p.id)) return;
  studio.update(({ brief }) => ({
    brief: {
      ...(ask ? talked(brief, ask, "Here are five more.") : (brief ?? newBrief())),
      view: "hook",
      hooks: { made: hooksFor(p), offers: openings.slice(0, 5).map((o) => ({ ...o, line: o.line.trim().slice(0, 600) })), picked: "" },
    },
  }));
}

export interface Writes {
  /** What to change about the script there is. */
  ask?: string;
  /** Written from the outline, whatever is there now. */
  fresh?: boolean;
  /** The first line, when it was picked. */
  hook?: Hook | null;
  /** The language it is to be in from now on. */
  language?: string;
}

/** A first draft, or the next version of the script after `ask`. */
async function script(studio: Studio, { ask = "", fresh = false, hook = null, language }: Writes, signal: AbortSignal) {
  const before = studio.peek();
  const lines = checked(before);
  const lang = language ?? before.language;
  const made = await askAi(
    {
      task: "script",
      idea: before.idea,
      tone: before.tone,
      lang,
      faceless: !!before.faceless,
      about: aboutOf(myProfile()),
      launch: !!before.launch,
      answers: answered(before),
      assets: listed(before),
      outline: beaten(before.brief?.outline),
      hook: hook && { line: hook.line, see: hook.see.slice(0, 300) },
      lines: fresh ? [] : lines.map((s) => ({ line: s.line.trim(), sources: s.sources ?? [] })),
      ask: fresh ? "" : ask,
      chat: lately(before),
    },
    signal,
  );
  signal.throwIfAborted();
  if (!studio.isOpen(before.id)) return;
  const now = studio.peek();
  const shots = [
    ...relined(now.shots.filter((s) => s.line.trim()), made.lines).map((s, i) => (i === 0 && hook ? { ...s, ...opens(hook) } : s)),
    ...now.shots.filter((s) => !s.line.trim() && s.clipId),
  ];
  const kept = new Set(ownTakes({ ...now, shots }));
  const lost = ownTakes(now).filter((take) => !kept.has(take)).length;
  if (lost && !window.confirm(`This change drops ${lost === 1 ? "a line" : `${lost} lines`} you already recorded. Delete ${lost === 1 ? "that take" : "those takes"}?`)) {
    throw new UserError("Nothing changed. Your takes are safe.");
  }
  studio.update((p) => ({
    shots,
    // What a viewer reads around the video was in the old language.
    ...(lang === p.language ? {} : { language: lang, cover: { ...p.cover, title: null }, postText: null }),
    brief: { ...talked(p.brief, ask, made.reply || (ask ? "Done." : "Here is a first draft.")), view: "script" },
  }));
}

/** How the approved script is filmed and edited. Lines planned before keep their shot. */
async function plan(studio: Studio, signal: AbortSignal) {
  const { id, ...before } = studio.peek();
  const lines = checked({ ...before, id });
  const setup = before.setup ?? DEFAULT_SETUP;
  const picked = lines[0] ? openingOf(lines[0]) : null;
  const made = await askAi(
    {
      task: "plan",
      idea: before.idea,
      tone: before.tone,
      lang: before.language,
      faceless: !!before.faceless,
      script: lines.map((s) => s.line.trim()),
      assets: listed({ ...before, id }).filter((a) => a.have || !before.faceless),
      recipe: before.faceless ? "motion" : setup.recipe,
      motion: setup.motion,
      hero: setup.hero,
      opening: picked?.see ? { seen: picked.seen, see: picked.see } : null,
    },
    signal,
  );
  signal.throwIfAborted();
  if (!studio.isOpen(id)) return;
  studio.update((p) => {
    const again = p.shots.some((s) => s.planned);
    const { lettering, ...look } = made.look;
    const brief = p.brief ?? newBrief();
    const assets = [...brief.assets];
    const shots = p.shots
      .filter((s) => s.line.trim() || s.clipId)
      .map((s) => {
        const i = lines.findIndex((l) => l.id === s.id);
        const shot = made.shots[i];
        if (!shot || s.planned === s.line || s.line !== lines[i].line) return s;
        const next = dress(s, shot, assets, studio.clips, !!p.faceless);
        return i === 0 && made.opening.see ? { ...next, opening: { ...made.opening, line: s.line.trim() } } : next;
      });
    // Later on, an unused one may have been taken out on purpose.
    if (!again) place(shots, assets, brief.assets, studio.clips);
    return {
      shots,
      brief: { ...brief, assets },
      // The look and the music are chosen once. After that they are the person's.
      style: again ? p.style : { ...p.style, accent: ACCENTS[made.accent], lettering, ...(p.style.look === "marker" ? CAPTIONS_FOR[look.style] : {}) },
      look: again ? (p.look ?? look) : look,
      music: again || p.music ? p.music : { mood: made.music.mood, bpm: TEMPO[made.music.mood], prompt: made.music.prompt, clipId: null, volume: BED_VOLUME[setup.bed], ...(setup.bed === "none" ? { off: true } : {}) },
      cover: { ...p.cover, title: p.cover.title ?? (made.title.trim() || null) },
      postText: p.postText ?? (made.post.trim() || null),
      checked: [],
    };
  });
}

/** A line in one of the voices there are. */
export async function readAloud(line: string, by: MadeVoice, lang: string, signal: AbortSignal) {
  if (by !== "mine") return askAi({ task: "voice", line, by, lang }, signal);
  const mine = myVoice();
  if (!mine) throw new UserError("Your copied voice isn't on this device. Copy it again, or record the line.");
  try {
    return await askAi({ task: "speak", line, lang, ...mine }, signal);
  } catch (e) {
    if (e instanceof VoiceGone) keepVoice(null);
    throw e;
  }
}

async function speak(studio: Studio, shot: Shot, signal: AbortSignal) {
  const project = studio.peek();
  const by = voiceOf(project);
  const line = shot.line.trim();
  const said = await readAloud(line, by, project.language, signal);
  const clip = await importVoice(said.audio, said.type, project.id);
  const words = said.words.length
    ? withScriptSpelling(said.words, line)
    : ((await estimateCaptions(clip, line))?.words ?? []);
  signal.throwIfAborted();
  await studio.addMedia(
    project.id,
    shot.id,
    clip,
    { voice: { clipId: clip.id, words, line: shot.line, by } },
    // The line or the voice may have been changed while this was recorded.
    (now, p) => now.line === shot.line && voiceOf(p) === by,
  );
}

async function draw(studio: Studio, shot: Shot, signal: AbortSignal) {
  if (!shot.pictureIdea) return;
  const project = studio.peek();
  const { image, type } = await askAi({ task: "picture", ...shot.pictureIdea }, signal);
  const clip = await importPicture(image, type, project.id);
  signal.throwIfAborted();
  await studio.addMedia(
    project.id,
    shot.id,
    clip,
    { picture: clip.id },
    // The picture may have been removed or replaced while this one was drawn. When the reel became
    // a copy, its files have new names, so only whether there was one counts.
    (now) => now.pictureIdea?.prompt === shot.pictureIdea?.prompt && !now.picture === !shot.picture,
  );
}

/**
 * Voice what is still missing, and draw what was asked for. One failure does not cost the others.
 * A planned shot only gets a drawn picture when it is in `fill`; the rest is the person's to show.
 */
async function furnish(studio: Studio, signal: AbortSignal, onProgress: (m: Making) => void, fill: ReadonlySet<string> | null = null) {
  const { shots, ...project } = studio.peek();
  const by = voiceOf({ ...project, shots });
  const jobs = [
    ...shots.filter((s) => (!fill || fill.has(s.id)) && s.voice?.by !== "me" && needsVoice(s, by)).map((s) => () => speak(studio, s, signal)),
    ...shots
      // What gets animated needs no stock photo.
      .filter((s) => (s.role ? fill?.has(s.id) : !fill) && !s.clipId && !s.picture && s.pictureIdea && !s.visual)
      .map((s) => () => draw(studio, s, signal)),
  ];
  const total = jobs.length;
  let done = 0;
  const failures: unknown[] = [];
  onProgress({ stage: "making", done, total });
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      try {
        await job();
        signal.throwIfAborted();
      } catch (e) {
        signal.throwIfAborted();
        failures.push(e);
      }
      onProgress({ stage: "making", done: ++done, total });
    }
  };
  await Promise.all(Array.from({ length: POOL }, work));
  if (failures.length) throw failures[0];
}

/**
 * Everything the app makes by itself. The work stops when the screen using this goes away;
 * what is finished by then is already in the reel.
 */
export function useMaker() {
  const studio = useStudio();
  const latest = useRef(studio);
  useEffect(() => {
    latest.current = studio;
  });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const [making, setMaking] = useState<Making | null>(null);
  const started = useRef("");
  const { project, isOpen } = studio;
  useEffect(() => {
    // Opening another reel ends the work for this one.
    if (started.current && !isOpen(started.current)) abort.current?.abort();
  }, [project.id, isOpen]);

  /** Resolves to true when all of it worked, false when stopped, and throws what went wrong. */
  const run = useCallback(async (work: (s: Studio, signal: AbortSignal) => Promise<void>): Promise<boolean> => {
    abort.current?.abort();
    const control = new AbortController();
    abort.current = control;
    const { id } = latest.current.peek();
    started.current = id;
    // Without this a phone screen turns off and suspends the work.
    const lock = await navigator.wakeLock?.request("screen").catch(() => null);
    try {
      control.signal.throwIfAborted();
      await work(latest.current, control.signal);
      // Stopped, or on another reel, while the last piece was being stored.
      return !control.signal.aborted && latest.current.isOpen(id);
    } catch (e) {
      if (control.signal.aborted || !latest.current.isOpen(id)) return false;
      throw e;
    } finally {
      void lock?.release().catch(() => undefined);
      if (abort.current === control) setMaking(null);
    }
  }, []);

  return {
    making,
    stop: useCallback(() => abort.current?.abort(), []),
    question: useCallback(() => {
      setMaking({ stage: "asking" });
      return run(question);
    }, [run]),
    /** What happens in it, or that changed the way `ask` says. */
    outline: useCallback(
      (ask = "") => {
        setMaking({ stage: "outline" });
        return run((s, signal) => outline(s, ask, signal));
      },
      [run],
    ),
    hooks: useCallback(
      (ask = "") => {
        setMaking({ stage: "hooks" });
        return run((s, signal) => hooks(s, ask, signal));
      },
      [run],
    ),
    /** Write the script, or change it. */
    script: useCallback(
      (how: Writes = {}) => {
        setMaking({ stage: "writing" });
        return run((s, signal) => script(s, how, signal));
      },
      [run],
    ),
    /** Turn the approved script into shots to film and an edit. */
    plan: useCallback(() => {
      setMaking({ stage: "planning" });
      return run(plan);
    }, [run]),
    /** Bring voices, and pictures of older reels, up to date with the shots. */
    refresh: useCallback(() => run((s, signal) => furnish(s, signal, setMaking)), [run]),
    /** Stand in for the shots the person does not want to film. */
    fill: useCallback(
      () =>
        run(async (s, signal) => {
          const empty = new Set(s.peek().shots.filter((x) => !isFilmed(x) && x.line.trim()).map((x) => x.id));
          s.update((p) => ({
            shots: p.shots.map((x) =>
              !empty.has(x.id) || x.clipId || x.picture
                ? x
                : { ...x, role: "graphic" as const, graphic: x.graphic ?? (x.pictureIdea ? null : plainWords(x.line)) },
            ),
          }));
          await furnish(s, signal, setMaking, empty);
        }),
      [run],
    ),
    /** Another picture from the same idea. */
    redraw: useCallback((shot: Shot) => run((s, signal) => draw(s, shot, signal)), [run]),
  };
}
export type Maker = ReturnType<typeof useMaker>;
