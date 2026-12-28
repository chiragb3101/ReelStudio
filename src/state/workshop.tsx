"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { askAi } from "@/core/ai";
import type { AiAsk } from "@/core/ai-contract";
import { pagesOf, picturesFor, rehearse, settingFor } from "@/core/art";
import { spread, tokenize } from "@/core/captions";
import { drawFrame } from "@/core/draw";
import { openingOf } from "@/core/hooks";
import { DEFAULT_LOOK } from "@/core/look";
import { importTrack, UserError } from "@/core/media";
import { asArt, gather, sheetOf, shownIn, type Found } from "@/core/photos";
import { speakingSeconds } from "@/core/project";
import { isLight, styleOf } from "@/core/setup";
import { buildTimeline, fits, placeOf, type Segment } from "@/core/timeline";
import { FPS, type Art, type Clip, type Project, type Shot } from "@/core/types";
import { useStudio, type Studio } from "./studio";

const POOL = 4;
type SceneAsk = Extract<AiAsk, { task: "scene" }>;

/** Something is meant to be animated here: around a take that is planned or filmed, or in place of one. */
export function wantsArt(s: Shot): boolean {
  if (!s.visual?.trim() || s.planned !== s.line || !s.line.trim() || s.card) return false;
  // What the person was asked to show comes first; the scene is built around it.
  return placeOf(s) === "scene" ? s.role === "graphic" || !!s.picture : placeOf(s) !== null;
}
const needsArt = (s: Shot) => wantsArt(s) && !fits(s.art, s);
/** Without a camera the voice comes within seconds, and the scene is better timed to it than to a guess. */
const isDue = (s: Shot, p: Project) => needsArt(s) && (!p.faceless || !!s.clipId || s.voice?.line === s.line);

/** The shot as it is in the reel, or as it will be once it is filmed. */
function segmentOf(shot: Shot, project: Project, clips: ReadonlyMap<string, Clip>, art: Art): Segment {
  const layout = placeOf(shot) ?? "scene";
  const real = buildTimeline(project, clips).segments.find((s) => s.shot.id === shot.id);
  if (real) return { ...real, shot: { ...real.shot, art }, layout };
  const seconds = Math.max(1.6, speakingSeconds(shot.line)) + 0.4;
  return {
    shot: { ...shot, art }, index: 1, kind: layout === "scene" ? "scene" : "clip", startFrame: 0, frames: Math.round(seconds * FPS),
    sourceStart: 0, sourceEnd: 0, sound: null, words: spread(tokenize(shot.line), [{ start: 0.15, end: seconds - 0.4 }]), layout, fresh: false, leaves: "cut",
  };
}

const jpeg = (canvas: HTMLCanvasElement) => canvas.toDataURL("image/jpeg", 0.72);

/** Somebody-shaped, for looking at a scene before there is a take. */
function standIn(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 270;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = "#8D9196";
  ctx.beginPath();
  ctx.ellipse(135, 172, 66, 88, 0, 0, 7);
  ctx.roundRect(18, 276, 234, 260, 80);
  ctx.fill();
  return canvas;
}

/** Frames of a scene the way they will be seen, for the model to check its own work. Null if it cannot be drawn. */
async function look(art: Art, shot: Shot, project: Project, clips: ReadonlyMap<string, Clip>, found: readonly Found[], signal: AbortSignal): Promise<{ frames: string[]; faults: string[] } | { error: string }> {
  const segment = segmentOf(shot, project, clips, art);
  const layout = segment.layout ?? "scene";
  const pictures = new Map([...picturesFor({ picture: shot.picture }, clips), ...found.map((p) => [p.name, p.clip] as const)]);
  // Still, without the smear of a whip at its ends, which would look like a mistake.
  const setting = settingFor(segment, project, clips, layout, art.speaks).then((s) => ({ ...s, enter: false, leave: false }));
  const act = rehearse(art.code, setting, pictures);
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 640;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return { frames: [], faults: [] };
  const person = standIn();
  const behind = document.createElement("canvas");
  behind.width = person.width;
  behind.height = person.height;
  const wall = behind.getContext("2d");
  if (wall) {
    wall.fillStyle = "#C9CCD1";
    wall.fillRect(0, 0, behind.width, behind.height);
    wall.drawImage(person, 0, 0);
  }
  const frames: string[] = [];
  const faults = new Set<string>();
  try {
    for (const at of [0, 0.3, 0.55, 0.8, 0.97]) {
      signal.throwIfAborted();
      const f = Math.min(segment.frames - 1, Math.floor(segment.frames * at));
      const image = await act.frame(f, 1 / 3);
      // Only the scene's own mistakes can be repaired by writing it again.
      if (!image && !act.failed) throw new UserError("Animations couldn’t start here. Check your connection and try again.");
      if (!image) return { error: act.failed ?? "nothing was drawn" };
      ctx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
      const cut = layout === "behind";
      const take = layout === "scene" ? null : { image: cut ? person : behind, width: 270, height: 480 };
      drawFrame(ctx, { ...segment, kind: layout === "scene" ? "scene" : "clip", fresh: false }, f, take, project.style, { image, cut });
      image.close();
      for (const fault of await act.faults(f)) faults.add(fault);
      frames.push(jpeg(canvas));
    }
    return { frames, faults: [...faults].slice(0, 8) };
  } finally {
    act.drop();
  }
}

const about = (s: Shot | undefined) => (s ? (s.visual?.trim() ? s.visual : `the person says: ${s.line}`).slice(0, 600) : "");

/** Has one scene written, tried out, repaired and looked over. */
async function compose(shot: Shot, project: Project, clips: ReadonlyMap<string, Clip>, ask: string, signal: AbortSignal): Promise<{ art: Art; photos: Clip[] }> {
  const at = project.shots.findIndex((s) => s.id === shot.id);
  const blank: Art = { code: "", sounds: [], speaks: false, line: shot.line, layout: placeOf(shot) ?? "scene" };
  const segment = segmentOf(shot, project, clips, blank);
  const from = segment.sound?.start ?? 0;
  const { bg, alt, ink, pop, motif } = project.look ?? DEFAULT_LOOK;
  const picture = shot.picture ? clips.get(shot.picture) : undefined;
  const light = isLight(project.setup, segment.layout);
  const opening = at === 0 ? openingOf(shot) : null;
  // A change keeps the photographs the scene is built on.
  const had = ask ? (shot.art?.photos ?? []).flatMap((p) => {
    const clip = clips.get(p.clipId);
    return clip ? [{ ...p, cut: clip.blob.type !== "image/jpeg", clip }] : [];
  }) : [];
  const found = had.length || light ? had : await gather(shot.photos ?? [], project.id, signal);
  const sheet = await sheetOf(found);
  const base: SceneAsk = {
    task: "scene",
    line: shot.line.trim(),
    lang: project.language,
    visual: (shot.visual ?? "").slice(0, 1200),
    layout: segment.layout ?? "scene",
    light,
    motion: styleOf(project),
    look: { bg, alt, ink, pop, motif, accent: project.style.accent, lettering: project.style.lettering ?? "condensed" },
    seconds: segment.frames / FPS,
    words: segment.words.slice(0, 120).map((w) => ({ text: w.text.slice(0, 60), start: Math.max(0, w.start - from), end: Math.max(0, w.end - from) })),
    before: about(project.shots[at - 1]),
    after: about(project.shots[at + 1]),
    picture: picture ? (project.brief?.assets.find((a) => a.id === shot.asset)?.name ?? "a picture").slice(0, 300) : "",
    pictureSize: picture ? `${picture.width} by ${picture.height}` : "",
    photos: found.map(({ name, what, cut, person = false }) => ({ name, what, cut, person })),
    sources: pagesOf(shot).slice(0, 6),
    ...(sheet ? { sheet } : {}),
    first: at === 0,
    ...(opening ? { seen: opening.seen } : {}),
    last: at === project.shots.length - 1,
    now: ask ? (shot.art?.code ?? "") : "",
    ask,
    error: "",
    frames: [],
  };
  const write = async (request: SceneAsk): Promise<Art> => ({ ...blank, ...(await askAi(request, signal)) });

  let art = await write(base);
  let seen = await look(art, shot, project, clips, found, signal);
  for (let tries = 0; "error" in seen; tries++) {
    if (tries === 2) throw new UserError("One animation didn’t come out right. Try again, or ask for something simpler.");
    art = await write({ ...base, ask: "", now: art.code, error: seen.error.slice(0, 600) });
    seen = await look(art, shot, project, clips, found, signal);
  }
  // One look at its own work catches what cannot be seen in code. A second only while lettering still collides.
  for (let looks = 0; looks < 2 && (looks === 0 || seen.faults.length); looks++) {
    try {
      const better = await write({ ...base, ask: "", now: art.code, frames: seen.frames, error: seen.faults.join("; ").slice(0, 600) });
      if (better.code === art.code) break;
      const now = await look(better, shot, project, clips, found, signal);
      if ("error" in now || now.faults.length > seen.faults.length) break;
      art = better;
      seen = now;
    } catch (e) {
      signal.throwIfAborted();
      console.warn("scene kept as it was:", e);
    }
  }
  const shown = shownIn(art.code, found);
  return { art: { ...art, ...asArt(shown) }, photos: shown.map((p) => p.clip) };
}

export interface Workshop {
  /** Scenes being made now, and how many of this batch are finished. */
  left: number;
  done: number;
  /** Shots whose scene did not work out, and what to say about it. */
  failed: ReadonlyMap<string, string>;
  retry: () => void;
  /** Make a scene again, or change it by asking. */
  remake: (shotId: string, ask: string) => Promise<void>;
  busy: (shotId: string) => boolean;
  /** Have a track made for this reel. */
  makeTrack: () => Promise<void>;
  tracking: boolean;
}

const Context = createContext<Workshop | null>(null);
export function useWorkshop(): Workshop {
  const shop = useContext(Context);
  if (!shop) throw new Error("useWorkshop needs WorkshopProvider");
  return shop;
}

/** What a scene was asked for. When it changes while the scene is made, the result comes too late. */
const order = (s: Shot, p: Project) => JSON.stringify([s.line, s.visual, placeOf(s), s.picture, p.look, p.style.accent, p.style.lettering, styleOf(p), s.photos, isLight(p.setup, placeOf(s))]);

/**
 * Makes the animations of the open reel, in the background, from the moment its shots are planned.
 * It outlives the steps, so scenes are finished while the person is still filming.
 */
export function WorkshopProvider({ children }: { children: ReactNode }) {
  const studio = useStudio();
  const latest = useRef<Studio>(studio);
  useEffect(() => {
    latest.current = studio;
  });
  const jobs = useRef(new Map<string, { order: string; stop: AbortController }>());
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<ReadonlyMap<string, string>>(new Map());
  const [tracking, setTracking] = useState(false);
  const { project, ai, ready, session } = studio;

  // Another reel: this one's scenes are asked for again when it is opened.
  useEffect(() => {
    const now = jobs.current;
    return () => {
      for (const j of now.values()) j.stop.abort();
      now.clear();
      setRunning(new Set());
      setFailed(new Map());
      setDone(0);
    };
  }, [session]);

  const start = useCallback(async (shotId: string, ask: string): Promise<void> => {
    const { peek, clips, addArt, isOpen } = latest.current;
    const reel = peek();
    const shot = reel.shots.find((s) => s.id === shotId);
    if (!shot) return;
    jobs.current.get(shotId)?.stop.abort();
    const job = { order: order(shot, reel), stop: new AbortController() };
    jobs.current.set(shotId, job);
    const show = () => setRunning(new Set(jobs.current.keys()));
    show();
    try {
      const { art, photos } = await compose(shot, reel, clips, ask, job.stop.signal);
      job.stop.signal.throwIfAborted();
      if (isOpen(reel.id)) {
        await addArt(reel.id, shotId, art, photos, (now, p) => order(now, p) === job.order);
        update();
      }
      setDone((n) => n + 1);
    } finally {
      if (jobs.current.get(shotId) === job) jobs.current.delete(shotId);
      show();
    }
    function update() {
      setFailed((m) => {
        const next = new Map(m);
        next.delete(shotId);
        return next;
      });
    }
  }, []);

  // Whatever is missing gets made, a few at a time, first shots first.
  useEffect(() => {
    if (!ready || !ai) return;
    // Not the reel as last rendered: a scene finished since then would be made, and paid for, again.
    const project = latest.current.peek();
    for (const [id, job] of jobs.current) {
      const shot = project.shots.find((s) => s.id === id);
      if (!shot || order(shot, project) !== job.order) job.stop.abort();
    }
    const waiting = project.shots.filter((s) => isDue(s, project) && !jobs.current.has(s.id) && !failed.has(s.id));
    for (const shot of waiting.slice(0, Math.max(0, POOL - jobs.current.size))) {
      start(shot.id, "").catch((e: unknown) => {
        // Aborted: the shot changed, and is picked up again as it is now.
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (!(e instanceof UserError)) console.error("scene:", e);
        // Anything else that goes wrong is kept too, or it would be paid for again and again.
        setFailed((m) => new Map(m).set(shot.id, e instanceof UserError ? e.message : "One animation didn’t come out right. Try again."));
      });
    }
  }, [project, ai, ready, failed, running, start]);

  const waiting = project.shots.filter((s) => isDue(s, project) && !failed.has(s.id)).length;

  const makeTrack = useCallback(async () => {
    const { peek, keepTrack } = latest.current;
    const { music, id, shots } = peek();
    if (!music) return;
    setTracking(true);
    try {
      const seconds = Math.min(200, Math.max(10, shots.reduce((n, s) => n + speakingSeconds(s.line) + 0.5, 0)));
      const made = await askAi({ task: "music", prompt: music.prompt || `${music.mood} background music`, bpm: music.bpm, seconds });
      const clip = await importTrack(made.audio, made.type, id);
      // Whatever they chose while it was being made stays chosen.
      await keepTrack(id, clip, JSON.stringify(peek().music) === JSON.stringify(music));
    } finally {
      setTracking(false);
    }
  }, []);

  const value = useMemo<Workshop>(
    () => ({
      left: ai ? Math.max(waiting, running.size) : 0,
      done,
      failed,
      retry: () => setFailed(new Map()),
      remake: (id, ask) => start(id, ask),
      busy: (id) => running.has(id),
      makeTrack,
      tracking,
    }),
    [ai, waiting, running, done, failed, start, makeTrack, tracking],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

