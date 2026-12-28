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
import { asWritten, clipSound, estimateCaptions, hearClip, type ListenProgress } from "@/core/listen";
import { importClip, importImage, UserError } from "@/core/media";
import { cutOneTake } from "@/core/one-take";
import { copyReel, mediaOf, newBrief, newProject, newShot, withoutLost } from "@/core/project";
import { buildTimeline, trimToSpeech, type Timeline } from "@/core/timeline";
import type { Art, Clip, Project, Shot, Step } from "@/core/types";

const CURRENT_KEY = "reelstudio-current";

export type SaveState = "saved" | "saving" | "failed";

export interface Studio {
  /** False until the saved project has been read back. */
  ready: boolean;
  project: Project;
  /** The project right now, for async work that outlives a render. */
  peek: () => Project;
  /** The edit right now, for the same reason. */
  peekTimeline: () => Timeline;
  /** Whether this is still the open reel, also after it had to become a separate copy. */
  isOpen: (projectId: string) => boolean;
  /** Changes when another reel is opened, but not when this one becomes a copy. */
  session: number;
  clips: ReadonlyMap<string, Clip>;
  timeline: Timeline;
  saveState: SaveState;
  /** A video is being read in; the timeline is about to change. */
  importing: boolean;
  /** The shot Film should open on, when sent there to replace one. */
  focusShot: string | null;
  /** Something that happened to this reel which the person should know. */
  notice: string | null;
  dismissNotice: () => void;
  setFocusShot: (id: string | null) => void;
  /** Whether this server can write, voice and draw. */
  ai: boolean;
  /** Whether it can also copy somebody's own voice. */
  copiesVoices: boolean;
  /** Whether AI can compose a track. */
  composes: boolean;
  /** Ask the server again what it can do, after the person changed the plan it writes on. */
  checkAi: () => void;
  /** Take in something of the person's own, and put it in every shot that waits for it. */
  attachAsset: (assetId: string, file: Blob, name: string) => Promise<void>;
  removeAsset: (assetId: string) => void;
  update: (patch: Partial<Project> | ((p: Project) => Partial<Project>)) => void;
  updateShot: (id: string, patch: Partial<Shot> | ((s: Shot) => Partial<Shot>)) => void;
  setStep: (step: Step) => void;
  /** Check, store and attach a video to a shot. Throws UserError with a readable message. */
  attachClip: (shotId: string, file: Blob, name: string, recorded: boolean) => Promise<void>;
  removeClip: (shotId: string) => void;
  /** Store something the app made and hang it on a shot, unless `wanted` says it came too late. */
  addMedia: (
    projectId: string,
    shotId: string,
    clip: Clip,
    patch: Partial<Shot>,
    wanted: (s: Shot, p: Project) => boolean,
  ) => Promise<void>;
  /** Hang a finished animation on a shot, with the photographs it shows. */
  addArt: (projectId: string, shotId: string, art: Art, photos: readonly Clip[], wanted: (s: Shot, p: Project) => boolean) => Promise<void>;
  /** Play a stored track under the reel. */
  keepTrack: (projectId: string, clip: Clip, play: boolean) => Promise<void>;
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
  /** A new reel, with anything already known about it. */
  startProject: (start?: Partial<Pick<Project, "launch">>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
}

const Context = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = useContext(Context);
  if (!studio) throw new Error("useStudio needs StudioProvider");
  return studio;
}

/** How somebody's own file fills a shot. Without speech in it, their voice goes over it. */
export function shows(clip: Clip, speaks: boolean): Partial<Shot> {
  if (clip.kind === "picture") return { picture: clip.id, clipId: null, framing: "fit", focus: 0.5, voiceOver: false };
  const portrait = Math.abs(clip.width / clip.height - 9 / 16) < 0.12;
  return {
    clipId: clip.id,
    picture: null,
    trimStart: 0,
    trimEnd: clip.duration,
    framing: portrait ? "fill" : "fit",
    focus: 0.5,
    captions: null,
    voiceOver: !speaks,
  };
}

const LEAVE = "This reel couldn’t be saved on this device. Leave it and lose the changes?";

function isBlank(p: Project): boolean {
  return !p.idea.trim() && !p.postText?.trim() && !p.brief?.assets.some((a) => a.clipId) && p.shots.every((s) => !s.line.trim() && !s.clipId);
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
  const [session, setSession] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [ai, setAi] = useState(false);
  const [copiesVoices, setCopiesVoices] = useState(false);
  const [composes, setComposes] = useState(false);
  const checkAi = useCallback(() => {
    fetch("/api/ai")
      .then((r) => r.json())
      .then((r: { available?: boolean; copiesVoices?: boolean; composes?: boolean }) => {
        setAi(r.available === true);
        setCopiesVoices(r.copiesVoices === true);
        setComposes(r.composes === true);
      })
      .catch(() => undefined);
  }, []);
  const latest = useRef(project);
  const clipsRef = useRef(clips);
  const saved = useRef<Project | null>(null);
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  /** Reels that became a separate copy while open here, by the copy's id. */
  const moved = useRef(new Map<string, string>());
  const [importing, setImporting] = useState(0);
  const importingRef = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusShot, setFocusShot] = useState<string | null>(null);

  const putClips = useCallback((next: ReadonlyMap<string, Clip>) => {
    clipsRef.current = next;
    setClips(next);
  }, []);

  const commit = useCallback((next: Project) => {
    latest.current = next;
    setProject(next);
  }, []);

  const isOpen = useCallback(
    (id: string) => latest.current.id === id || latest.current.id === moved.current.get(id),
    [],
  );

  /** Resolves to whether everything is safely stored. Saves run one at a time, in order. */
  const flush = useCallback((): Promise<boolean> => {
    const p = latest.current;
    const footage = clipsRef.current;
    const save = async (): Promise<boolean> => {
      const current = () => latest.current.id === p.id;
      // Everything in this version went along when the reel became a copy.
      const copied = moved.current.get(p.id);
      if (copied && !current()) return saved.current?.id === copied;
      if (saved.current === p) {
        if (latest.current === p) setSaveState("saved");
        return true;
      }
      // A reel nobody has touched is not worth keeping; one that was emptied is.
      // Leaves "failed" standing: it means this browser's storage could not be opened.
      if (current() && !saved.current && isBlank(p)) {
        setSaveState((s) => (s === "saving" ? "saved" : s));
        return true;
      }
      const base = saved.current?.id === p.id ? saved.current.updatedAt : null;
      try {
        if ((await db.saveReel(p, [...footage.values()], base)) === "conflict") {
          // Another tab saved this reel first. Keep both versions rather than pick one.
          const mine = current();
          const copy = copyReel(mine ? latest.current : p, (mine ? clipsRef.current : footage).values());
          if (mine) {
            // Move over before the slow save, so whatever arrives meanwhile lands on the copy.
            moved.current.set(p.id, copy.project.id);
            saved.current = null;
            putClips(new Map(copy.clips.map((c) => [c.id, c])));
            commit(copy.project);
          }
          await db.saveReel(copy.project, copy.clips, null).catch((e: unknown) => {
            if (mine) setSaveState("failed");
            throw e;
          });
          if (mine && latest.current.id === copy.project.id) {
            saved.current = copy.project;
            remember(copy.project.id);
            setSaveState(latest.current === copy.project ? "saved" : "saving");
            setNotice("This reel was also changed in another tab, so this version is now a separate reel. Both are in My reels.");
          }
          return true;
        }
      } catch (e) {
        console.error(e);
        if (current()) setSaveState("failed");
        return false;
      }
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
  }, [commit, putClips]);

  const show = useCallback(
    async (p: Project, step: Step = p.step) => {
      const footage = new Map((await db.loadClips(p.id)).map((c) => [c.id, c]));
      putClips(footage);
      moved.current.delete(p.id);
      if (latest.current.id !== p.id) setSession((n) => n + 1);
      saved.current = p;
      // Never claim footage that is not there.
      const lost = mediaOf(p).some((id) => !footage.has(id));
      const shots = p.shots.map((s) => withoutLost(s, footage));
      const music = p.music?.clipId && !footage.has(p.music.clipId) ? { ...p.music, clipId: null } : p.music;
      const brief = p.brief && {
        ...p.brief,
        assets: p.brief.assets.map((a) => (a.clipId && !footage.has(a.clipId) ? { ...a, clipId: null } : a)),
      };
      commit(lost || step !== p.step ? { ...p, shots, step, ...(brief ? { brief } : {}), ...(music ? { music } : {}) } : p);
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
    checkAi();
    return () => {
      live = false;
    };
  }, [show, checkAi]);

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

  /** Coming back to this tab: pick up what another tab saved meanwhile. */
  const catchUp = useCallback(async () => {
    const idle = () => saved.current === latest.current && !importingRef.current;
    if (!idle()) return;
    const { id, updatedAt, step } = latest.current;
    const there = await db.getProject(id);
    if (!there || there.updatedAt === updatedAt || !idle() || latest.current.id !== id) return;
    // Stay on this tab's own step, so nothing open on it is torn down.
    await show(there, step);
  }, [show]);
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === "visible") void catchUp().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [catchUp]);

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
    const used = new Set(mediaOf(latest.current));
    const kept = [...clipsRef.current].filter(([id]) => used.has(id));
    if (kept.length !== clipsRef.current.size) putClips(new Map(kept));
  }, [putClips]);

  /** Take a new file in, as part of the reel that is open now. */
  const keep = useCallback(
    (clip: Clip) =>
      putClips(new Map(clipsRef.current).set(clip.id, { ...clip, projectId: latest.current.id })),
    [putClips],
  );

  /** Counts imports, so nobody exports the old footage while the new is on its way. */
  const whileImporting = useCallback(async <T,>(work: () => Promise<T>): Promise<T> => {
    setImporting(++importingRef.current);
    // Ask the browser not to evict footage under storage pressure.
    void navigator.storage?.persist?.().catch(() => undefined);
    try {
      return await work();
    } finally {
      setImporting(--importingRef.current);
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
      if (!isOpen(projectId)) return;
      // Reference the clip before awaiting anything, or another shot's cleanup would drop it.
      keep(clip);
      updateShot(shotId, (s) => ({
        // Silent footage goes under the voice that was made for this line.
        voiceOver: (!!s.voice || s.role === "asset" || s.role === "graphic") && !sound.speech.length,
        clipId: clip.id,
        trimStart: trim.start,
        trimEnd: trim.end,
        focus: 0.5,
        framing: "fill",
        card: false,
        captions,
      }));
      // New footage has not been watched yet.
      update((p) => ({ checked: p.checked?.filter((id) => id !== shotId) ?? [] }));
      forgetUnused();
      await flush();
    }),
    [flush, whileImporting, keep, isOpen, update, updateShot, forgetUnused],
  );

  const removeClip = useCallback<Studio["removeClip"]>(
    (shotId) => {
      updateShot(shotId, { clipId: null, trimStart: 0, trimEnd: 0, captions: null, voiceOver: false });
      forgetUnused();
    },
    [updateShot, forgetUnused],
  );

  const addMedia = useCallback<Studio["addMedia"]>(
    async (projectId, shotId, clip, patch, wanted) => {
      const shot = latest.current.shots.find((s) => s.id === shotId);
      if (!isOpen(projectId) || !shot || !wanted(shot, latest.current)) return;
      keep(clip);
      updateShot(shotId, patch);
      forgetUnused();
      await flush();
    },
    [flush, keep, isOpen, updateShot, forgetUnused],
  );

  const addArt = useCallback<Studio["addArt"]>(
    async (projectId, shotId, art, photos, wanted) => {
      const shot = latest.current.shots.find((s) => s.id === shotId);
      if (!isOpen(projectId) || !shot || !wanted(shot, latest.current)) return;
      for (const clip of photos) keep(clip);
      updateShot(shotId, { art });
      forgetUnused();
      await flush();
    },
    [flush, keep, isOpen, updateShot, forgetUnused],
  );

  const keepTrack = useCallback<Studio["keepTrack"]>(
    async (projectId, clip, play) => {
      if (!isOpen(projectId)) return;
      keep(clip);
      update((p) => ({
        music: {
          mood: "drive", bpm: 112, prompt: "", volume: 0.5, clipId: null, ...p.music,
          tracks: [...new Set([...(p.music?.tracks ?? []), ...(p.music?.clipId ? [p.music.clipId] : []), clip.id])],
          ...(play ? { clipId: clip.id, off: false, song: null } : {}),
        },
      }));
      forgetUnused();
      await flush();
    },
    [flush, keep, isOpen, update, forgetUnused],
  );

  const attachAsset = useCallback<Studio["attachAsset"]>(
    (assetId, file, name) => whileImporting(async () => {
      const projectId = latest.current.id;
      const clip = file.type.startsWith("image/")
        ? await importImage(file, name, projectId)
        : await importClip(file, { projectId, name, recorded: false });
      const { speech } = clip.kind === "picture" ? { speech: [] } : await clipSound(clip);
      if (!isOpen(projectId)) return;
      const before = latest.current.brief?.assets.find((a) => a.id === assetId)?.clipId;
      keep(clip);
      update((p) => {
        const brief = p.brief ?? newBrief();
        const assets = brief.assets.map((a) => (a.id === assetId ? { ...a, clipId: clip.id, speaks: speech.length > 0 } : a));
        return {
          brief: { ...brief, assets },
          shots: p.shots.map((s) => {
            if (s.role !== "asset" || s.asset !== assetId) return s;
            const now = s.clipId ?? s.picture;
            return now && now !== before ? s : { ...s, ...shows(clip, speech.length > 0) };
          }),
          checked: p.checked?.filter((id) => p.shots.find((s) => s.id === id)?.asset !== assetId) ?? [],
        };
      });
      forgetUnused();
      await flush();
    }),
    [flush, whileImporting, keep, isOpen, update, forgetUnused],
  );

  const removeAsset = useCallback<Studio["removeAsset"]>(
    (assetId) => {
      update((p) => ({
        ...(p.brief
          ? { brief: { ...p.brief, assets: p.brief.assets.map((a) => (a.id === assetId ? { ...a, clipId: null } : a)) } }
          : {}),
        shots: p.shots.map((s) =>
          s.role === "asset" && s.asset === assetId
            ? { ...s, clipId: null, picture: null, trimStart: 0, trimEnd: 0, captions: null, voiceOver: false }
            : s,
        ),
      }));
      forgetUnused();
    },
    [update, forgetUnused],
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
      if (!isOpen(projectId)) return 0;
      keep(clip);

      const { shots } = latest.current;
      const cuts = cutOneTake(heard, shots.map((s) => s.line), clip.duration);
      if (!cuts.length) {
        const trim = trimToSpeech(speech, clip.duration);
        const shot: Shot = {
          ...newShot(asWritten(heard, latest.current.language).map((w) => w.text).join(" ")),
          clipId: clip.id,
          trimStart: trim.start,
          trimEnd: trim.end,
        };
        shot.captions = heard.length ? { words: asWritten(heard, latest.current.language), source: "heard", line: shot.line } : null;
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
              words: asWritten(withScriptSpelling(cut.words, s.line), latest.current.language),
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
    [flush, whileImporting, keep, isOpen, update, forgetUnused],
  );

  const openProject = useCallback<Studio["openProject"]>(
    async (id) => {
      if (!(await flush()) && !window.confirm(LEAVE)) return;
      const found = (await db.listProjects()).find((p) => p.id === id);
      if (found) await show(found);
    },
    [flush, show],
  );

  const startProject = useCallback<Studio["startProject"]>(async (start) => {
    if (!(await flush()) && !window.confirm(LEAVE)) return;
    putClips(new Map());
    const fresh = { ...newProject(), ...start };
    saved.current = null;
    setSession((n) => n + 1);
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
        setSession((n) => n + 1);
        commit(newProject());
      }
    },
    [commit, putClips],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);
  const peek = useCallback(() => latest.current, []);
  const peekTimeline = useCallback(() => buildTimeline(latest.current, clipsRef.current), []);
  const { shots, music } = project;
  const timeline = useMemo(() => buildTimeline({ shots, music }, clips), [shots, music, clips]);

  const value = useMemo<Studio>(
    () => ({
      ready,
      project,
      peek,
      peekTimeline,
      isOpen,
      session,
      clips,
      timeline,
      saveState,
      importing: importing > 0,
      focusShot,
      setFocusShot,
      notice,
      dismissNotice,
      ai,
      copiesVoices,
      composes,
      checkAi,
      attachAsset,
      removeAsset,
      update,
      updateShot,
      setStep,
      attachClip,
      removeClip,
      addMedia,
      addArt,
      keepTrack,
      attachOneTake,
      listProjects: db.listProjects,
      openProject,
      startProject,
      deleteProject,
    }),
    [
      ready, project, peek, peekTimeline, isOpen, session, clips, timeline, saveState, importing, focusShot, notice, dismissNotice, ai, copiesVoices, composes, checkAi, attachAsset, removeAsset, update, updateShot, setStep,
      attachClip, removeClip, addMedia, addArt, keepTrack, attachOneTake, openProject, startProject, deleteProject,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
