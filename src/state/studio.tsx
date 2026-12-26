"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as db from "@/core/db";
import { withScriptSpelling } from "@/core/captions";
import { clipSound, estimateCaptions, hearClip, type ListenProgress } from "@/core/listen";
import { importClip, UserError } from "@/core/media";
import { cutOneTake } from "@/core/one-take";
import { newProject, newShot } from "@/core/project";
import { buildTimeline, trimToSpeech, type Timeline } from "@/core/timeline";
import type { Clip, Project, Shot, Step } from "@/core/types";

const CURRENT_KEY = "reelstudio-current";

export type SaveState = "saved" | "saving" | "failed";

export interface Studio {
  /** False until the saved project has been read back. */
  ready: boolean;
  project: Project;
  /** The project right now, for async work that outlives a render. */
  peek: () => Project;
  clips: ReadonlyMap<string, Clip>;
  timeline: Timeline;
  saveState: SaveState;
  /** A video is being read in; the timeline is about to change. */
  importing: boolean;
  /** The shot Film should open on, when sent there to replace one. */
  focusShot: string | null;
  setFocusShot: (id: string | null) => void;
  /** Whether this server has a writing assistant configured. */
  ai: boolean;
  update: (patch: Partial<Project> | ((p: Project) => Partial<Project>)) => void;
  updateShot: (id: string, patch: Partial<Shot> | ((s: Shot) => Partial<Shot>)) => void;
  setStep: (step: Step) => void;
  /** Check, store and attach a video to a shot. Throws UserError with a readable message. */
  attachClip: (shotId: string, file: Blob, name: string, recorded: boolean) => Promise<void>;
  removeClip: (shotId: string) => void;
  /**
   * One video covering the whole script: find each line and cut the video up.
   * Resolves to how many lines were found; 0 means it was added as a single shot.
   */
  attachOneTake: (
    file: Blob,
    name: string,
    recorded: boolean,
    signal: AbortSignal,
    onProgress: (p: ListenProgress) => void,
  ) => Promise<number>;
  listProjects: () => Promise<Project[]>;
  openProject: (id: string) => Promise<void>;
  startProject: () => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
}

const Context = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = useContext(Context);
  if (!studio) throw new Error("useStudio needs StudioProvider");
  return studio;
}

const LEAVE = "This reel couldn’t be saved on this device. Leave it and lose the changes?";

function isBlank(p: Project): boolean {
  return !p.idea.trim() && !p.postText?.trim() && p.shots.every((s) => !s.line.trim() && !s.clipId);
}

function remember(id: string) {
  try {
    localStorage.setItem(CURRENT_KEY, id);
  } catch {
    // Storage blocked: the app still works, it just will not reopen this reel.
  }
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const [project, setProject] = useState<Project>(newProject);
  const [clips, setClips] = useState<ReadonlyMap<string, Clip>>(new Map());
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [ai, setAi] = useState(false);
  const latest = useRef(project);
  const clipsRef = useRef(clips);
  const saved = useRef<Project | null>(null);
  /** Footage known to be in storage; anything else is written with the next save. */
  const stored = useRef(new Set<string>());
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const [importing, setImporting] = useState(0);
  const [focusShot, setFocusShot] = useState<string | null>(null);

  const putClips = useCallback((next: ReadonlyMap<string, Clip>) => {
    clipsRef.current = next;
    setClips(next);
  }, []);

  const commit = useCallback((next: Project) => {
    latest.current = next;
    setProject(next);
  }, []);

  /** Resolves to whether everything is safely stored. Saves run one at a time, in order. */
  const flush = useCallback((): Promise<boolean> => {
    const p = latest.current;
    const footage = clipsRef.current;
    const save = async (): Promise<boolean> => {
      const current = () => latest.current.id === p.id;
      // A reel nobody has touched is not worth keeping; one that was emptied is.
      if (saved.current === p || (current() && !saved.current && isBlank(p))) {
        if (latest.current === p) setSaveState("saved");
        return true;
      }
      const added = p.shots.flatMap((s) => {
        const clip = s.clipId && !stored.current.has(s.clipId) ? footage.get(s.clipId) : undefined;
        return clip ? [clip] : [];
      });
      try {
        await db.saveReel(p, [...new Set(added)]);
      } catch (e) {
        console.error(e);
        if (current()) setSaveState("failed");
        return false;
      }
      added.forEach((c) => stored.current.add(c.id));
      if (current()) {
        saved.current = p;
        remember(p.id);
        setSaveState(latest.current === p ? "saved" : "saving");
      }
      return true;
    };
    const result = writes.current.then(save);
    writes.current = result;
    return result;
  }, []);

  const show = useCallback(
    async (p: Project) => {
      const loaded = await db.loadClips(p.id);
      loaded.forEach((c) => stored.current.add(c.id));
      const footage = new Map(loaded.map((c) => [c.id, c]));
      putClips(footage);
      saved.current = p;
      // Never claim footage that is not there.
      const lost = p.shots.some((s) => s.clipId && !footage.has(s.clipId));
      commit(
        lost
          ? {
              ...p,
              shots: p.shots.map((s) =>
                s.clipId && !footage.has(s.clipId)
                  ? { ...s, clipId: null, trimStart: 0, trimEnd: 0, captions: null }
                  : s,
              ),
            }
          : p,
      );
      setFocusShot(null);
      setSaveState("saved");
      remember(p.id);
    },
    [commit, putClips],
  );

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const all = await db.listProjects();
        let id: string | null = null;
        try {
          id = localStorage.getItem(CURRENT_KEY);
        } catch {
          // Storage blocked.
        }
        const last = all.find((p) => p.id === id) ?? all[0];
        if (last && live) await show(last);
      } catch (e) {
        console.error(e);
        if (live) setSaveState("failed");
      }
      if (live) setReady(true);
    })();
    fetch("/api/ai")
      .then((r) => r.json())
      .then((r: { available?: boolean }) => live && setAi(r.available === true))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [show]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void flush(), 400);
    return () => clearTimeout(timer);
  }, [project, ready, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [flush]);

  const update = useCallback<Studio["update"]>(
    (patch) => {
      const p = latest.current;
      const change = typeof patch === "function" ? patch(p) : patch;
      commit({ ...p, ...change, updatedAt: Date.now() });
      // Say "saving" from the first keystroke, so "saved" is never shown over unsaved work.
      setSaveState((s) => (s === "failed" ? s : "saving"));
    },
    [commit],
  );

  const updateShot = useCallback<Studio["updateShot"]>(
    (id, patch) =>
      update((p) => ({
        shots: p.shots.map((s) =>
          s.id === id ? { ...s, ...(typeof patch === "function" ? patch(s) : patch) } : s,
        ),
      })),
    [update],
  );

  const setStep = useCallback((step: Step) => update({ step }), [update]);

  /** Lets go of unused footage in this tab. Storage lets go of it with the next successful save. */
  const forgetUnused = useCallback(() => {
    const used = new Set(latest.current.shots.map((s) => s.clipId));
    const kept = [...clipsRef.current].filter(([id]) => used.has(id));
    if (kept.length !== clipsRef.current.size) putClips(new Map(kept));
  }, [putClips]);

  /** Counts imports, so nobody exports the old footage while the new is on its way. */
  const whileImporting = useCallback(async <T,>(work: () => Promise<T>): Promise<T> => {
    setImporting((n) => n + 1);
    // Ask the browser not to evict footage under storage pressure.
    void navigator.storage?.persist?.().catch(() => undefined);
    try {
      return await work();
    } finally {
      setImporting((n) => n - 1);
    }
  }, []);

  const attachClip = useCallback<Studio["attachClip"]>(
    (shotId, file, name, recorded) => whileImporting(async () => {
      const projectId = latest.current.id;
      const clip = await importClip(file, { projectId, name, recorded });
      const line = latest.current.shots.find((s) => s.id === shotId)?.line ?? "";
      const sound = await clipSound(clip).catch((e: unknown) => {
        if (e instanceof UserError) throw e;
        throw new UserError("We couldn't read the sound in that video. Try another copy.");
      });
      const trim = trimToSpeech(sound.speech, clip.duration);
      const captions = await estimateCaptions(clip, line);
      if (latest.current.id !== projectId) return;
      // Reference the clip before awaiting anything, or another shot's cleanup would drop it.
      putClips(new Map(clipsRef.current).set(clip.id, clip));
      updateShot(shotId, {
        clipId: clip.id,
        trimStart: trim.start,
        trimEnd: trim.end,
        focus: 0.5,
        framing: "fill",
        card: false,
        captions,
      });
      // New footage has not been watched yet.
      update((p) => ({ checked: p.checked?.filter((id) => id !== shotId) ?? [] }));
      forgetUnused();
      await flush();
    }),
    [flush, whileImporting, putClips, update, updateShot, forgetUnused],
  );

  const removeClip = useCallback<Studio["removeClip"]>(
    (shotId) => {
      updateShot(shotId, { clipId: null, trimStart: 0, trimEnd: 0, captions: null });
      forgetUnused();
    },
    [updateShot, forgetUnused],
  );

  const attachOneTake = useCallback<Studio["attachOneTake"]>(
    (file, name, recorded, signal, onProgress) => whileImporting(async () => {
      const projectId = latest.current.id;
      const clip = await importClip(file, { projectId, name, recorded });
      const { speech } = await clipSound(clip);
      const heard = await hearClip(clip, latest.current.language, signal, onProgress).catch(
        (e: unknown) => {
          if (signal.aborted) throw e;
          console.error(e);
          throw new UserError(
            "We couldn't listen to that video. Check your connection and try again, or add one video per line above.",
          );
        },
      );
      signal.throwIfAborted();
      if (latest.current.id !== projectId) return 0;
      putClips(new Map(clipsRef.current).set(clip.id, clip));

      const { shots } = latest.current;
      const cuts = cutOneTake(heard, shots.map((s) => s.line), clip.duration);
      if (!cuts.length) {
        const trim = trimToSpeech(speech, clip.duration);
        const shot: Shot = {
          ...newShot(heard.map((w) => w.text).join(" ")),
          clipId: clip.id,
          trimStart: trim.start,
          trimEnd: trim.end,
        };
        shot.captions = heard.length ? { words: heard, source: "heard", line: shot.line } : null;
        const written = shots.filter((s) => s.line.trim() || s.clipId);
        update({ shots: [...written, shot] });
        forgetUnused();
        await flush();
        return 0;
      }
      update({
        checked: [],
        shots: shots.map((s, i) => {
          const cut = cuts.find((c) => c.lineIndex === i);
          if (!cut) return s;
          return {
            ...s,
            clipId: clip.id,
            trimStart: cut.start,
            trimEnd: cut.end,
            focus: 0.5,
            framing: "fill" as const,
            card: false,
            captions: {
              words: withScriptSpelling(cut.words, s.line),
              source: "heard" as const,
              line: s.line,
            },
          };
        }),
      });
      forgetUnused();
      await flush();
      return cuts.length;
    }),
    [flush, whileImporting, putClips, update, forgetUnused],
  );

  const openProject = useCallback<Studio["openProject"]>(
    async (id) => {
      if (!(await flush()) && !window.confirm(LEAVE)) return;
      const found = (await db.listProjects()).find((p) => p.id === id);
      if (found) await show(found);
    },
    [flush, show],
  );

  const startProject = useCallback(async () => {
    if (!(await flush()) && !window.confirm(LEAVE)) return;
    putClips(new Map());
    const fresh = newProject();
    saved.current = null;
    commit(fresh);
    setFocusShot(null);
    setSaveState("saved");
  }, [flush, commit, putClips]);

  const deleteProject = useCallback<Studio["deleteProject"]>(
    async (id) => {
      await writes.current;
      await db.deleteProject(id);
      if (latest.current.id === id) {
        saved.current = null;
        putClips(new Map());
        commit(newProject());
      }
    },
    [commit, putClips],
  );

  const peek = useCallback(() => latest.current, []);
  const { shots } = project;
  const timeline = useMemo(() => buildTimeline({ shots }, clips), [shots, clips]);

  const value = useMemo<Studio>(
    () => ({
      ready,
      project,
      peek,
      clips,
      timeline,
      saveState,
      importing: importing > 0,
      focusShot,
      setFocusShot,
      ai,
      update,
      updateShot,
      setStep,
      attachClip,
      removeClip,
      attachOneTake,
      listProjects: db.listProjects,
      openProject,
      startProject,
      deleteProject,
    }),
    [
      ready, project, peek, clips, timeline, saveState, importing, focusShot, ai, update, updateShot, setStep,
      attachClip, removeClip, attachOneTake, openProject, startProject, deleteProject,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
