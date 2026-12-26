import { useCallback, useEffect, useRef, useState } from "react";
import { askAi } from "@/core/ai";
import type { ACCENT_NAMES, AiResult } from "@/core/ai-contract";
import { normal, tokenize, withScriptSpelling } from "@/core/captions";
import { tidyGraphic } from "@/core/graphics";
import { estimateCaptions } from "@/core/listen";
import { importPicture, importVoice, UserError } from "@/core/media";
import { hasScene, needsVoice, newShot, voiceOf } from "@/core/project";
import type { Graphic, Shot } from "@/core/types";
import { useStudio, type Studio } from "./studio";

export const ACCENTS: Record<(typeof ACCENT_NAMES)[number], string> = {
  yellow: "#FFDC32",
  green: "#7CF29C",
  blue: "#7FD4FF",
  pink: "#FF9BC2",
};

const POOL = 3;

export type Making =
  | { stage: "writing" }
  /** Voices and pictures, by what is finished. */
  | { stage: "making"; done: number; total: number };

type Written = AiResult<"reel">["shots"][number];

function asGraphic(g: Written["graphic"]): Graphic | null {
  return g.kind === "none" ? null : tidyGraphic({ ...g, kind: g.kind });
}

/** Lay the model's edit over a shot. Footage keeps its own sound and picture. */
function dress(shot: Shot, made: Written): Shot {
  const graphic = asGraphic(made.graphic);
  const spell = (text: string) => tokenize(text).map(normal).join(" ");
  // Over footage the captions already say the line.
  const echo = !!shot.clipId && graphic?.kind === "words" && spell(graphic.title) === spell(shot.line);
  return {
    ...shot,
    direction: shot.direction || made.direction.trim(),
    graphic: echo ? null : graphic,
    emphasis: made.emphasis.slice(0, 4),
    transition: made.transition,
    pictureIdea: made.picture,
    // Something must be on screen even if the picture never arrives.
    ...(!shot.clipId && !graphic && !made.picture
      ? { graphic: { kind: "words" as const, title: shot.line, items: [], prefix: "", suffix: "" } }
      : {}),
  };
}

/** Script and edit, from the idea or for the lines already written. */
async function direct(studio: Studio, signal: AbortSignal) {
  const { id, idea, tone, shots } = studio.peek();
  const lines = shots.filter((s) => s.line.trim());
  if (lines.length > 20) throw new UserError("That's more than 20 lines. Remove some, then try again.");
  if (lines.some((s) => s.line.trim().length > 600)) {
    throw new UserError("One of your lines is over 600 characters. Split it, then try again.");
  }
  if (idea.trim().length > 4000) throw new UserError("Shorten your idea to 4,000 characters first.");
  const made = await askAi(
    { task: "reel", idea, tone, script: lines.map((s) => s.line.trim()) },
    signal,
  );
  signal.throwIfAborted();
  if (!studio.isOpen(id)) throw new Error("another reel was opened");
  studio.update((p) => ({
    shots: lines.length
      ? p.shots
          .filter((s) => s.line.trim() || s.clipId)
          .map((s) => {
            const i = lines.findIndex((l) => l.id === s.id);
            // Scenes that are already made may have been changed by hand.
            return i < 0 || hasScene(s) ? s : dress(s, made.shots[i]);
          })
      : [...made.shots.map((m) => dress(newShot(m.line.trim()), m)), ...p.shots.filter((s) => s.clipId)],
    style: p.shots.some(hasScene) ? p.style : { ...p.style, accent: ACCENTS[made.accent] },
    cover: { ...p.cover, title: p.cover.title ?? (made.title.trim() || null) },
    postText: p.postText ?? (made.post.trim() || null),
    checked: [],
  }));
}

async function speak(studio: Studio, shot: Shot, signal: AbortSignal) {
  const project = studio.peek();
  const by = voiceOf(project);
  const line = shot.line.trim();
  const said = await askAi({ task: "voice", line, by }, signal);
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

/** Voice and draw whatever is still missing. One failure does not cost the others. */
async function furnish(studio: Studio, signal: AbortSignal, onProgress: (m: Making) => void) {
  const { shots, ...project } = studio.peek();
  const by = voiceOf({ ...project, shots });
  const jobs = [
    ...shots.filter((s) => needsVoice(s, by)).map((s) => () => speak(studio, s, signal)),
    ...shots.filter((s) => !s.clipId && !s.picture && s.pictureIdea).map((s) => () => draw(studio, s, signal)),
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
    /** Idea or script in, whole reel out. */
    make: useCallback(() => {
      setMaking({ stage: "writing" });
      return run(async (s, signal) => {
        await direct(s, signal);
        await furnish(s, signal, setMaking);
      });
    }, [run]),
    /** Bring voices and pictures up to date with the shots. */
    refresh: useCallback(() => run((s, signal) => furnish(s, signal, setMaking)), [run]),
    /** Another picture from the same idea. */
    redraw: useCallback((shot: Shot) => run((s, signal) => draw(s, shot, signal)), [run]),
    /** Change a graphic by asking. */
    regraphic: useCallback(
      (shot: Shot, wish: string) =>
        run(async (s, signal) => {
          const now = shot.graphic ?? { kind: "none" as const, title: "", items: [], prefix: "", suffix: "" };
          const made = await askAi({ task: "graphic", line: shot.line.trim().slice(0, 600), wish, now }, signal);
          const graphic = asGraphic(made.graphic);
          if (!graphic && made.graphic.kind !== "none") {
            throw new UserError("That graphic came back empty. Try asking another way.");
          }
          s.updateShot(shot.id, (now) => ({
            graphic,
            emphasis: made.emphasis.slice(0, 4),
            // With nothing else to show, the line still stands as a text card.
            ...(graphic ? {} : { card: !now.clipId }),
          }));
        }),
      [run],
    ),
  };
}
export type Maker = ReturnType<typeof useMaker>;
