"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clipSound, hearCaptions, type ListenProgress } from "@/core/listen";
import type { Project, Shot } from "@/core/types";
import { useStudio } from "@/state/studio";

export type Listening =
  | { state: "idle" }
  | { state: "working"; progress: ListenProgress; done: number; total: number }
  | { state: "failed" };

const captionText = (s: Shot) => s.captions?.words.map((w) => w.text).join(" ") || s.line;

/** Replaces estimated captions with ones timed to the recorded voice. */
export function useListening() {
  const { project, clips, updateShot } = useStudio();
  const [status, setStatus] = useState<Listening>({ state: "idle" });
  /** A run finished: whatever is still estimated had nothing to hear. */
  const [finished, setFinished] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const latest = useRef<Project>(project);
  useEffect(() => {
    latest.current = project;
  }, [project]);
  useEffect(() => () => abort.current?.abort(), []);

  const run = useCallback(
    async (which: (s: Shot) => boolean) => {
      if (abort.current) return;
      const control = new AbortController();
      abort.current = control;
      try {
        const jobs: Shot[] = [];
        for (const s of latest.current.shots) {
          const clip = s.clipId ? clips.get(s.clipId) : undefined;
          if (clip && which(s) && (await clipSound(clip)).speech.length) jobs.push(s);
        }
        for (const [done, shot] of jobs.entries()) {
          const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
          if (!clip) continue;
          const report = (progress: ListenProgress) =>
            setStatus({ state: "working", progress, done, total: jobs.length });
          report({ phase: "listening" });
          const captions = await hearCaptions(
            clip,
            captionText(shot),
            latest.current.language,
            control.signal,
            report,
          );
          const now = latest.current.shots.find((s) => s.id === shot.id);
          // Leave it alone if the person changed the clip or the words meanwhile.
          if (!captions || now?.clipId !== shot.clipId || now.captions !== shot.captions) continue;
          updateShot(shot.id, (s) => ({
            captions,
            line: s.line.trim() ? s.line : captions.words.map((w) => w.text).join(" "),
          }));
        }
        setStatus({ state: "idle" });
        setFinished(true);
      } catch (e) {
        if (control.signal.aborted) return;
        console.error(e);
        setStatus({ state: "failed" });
      } finally {
        if (abort.current === control) abort.current = null;
      }
    },
    [clips, updateShot],
  );

  const cancel = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setStatus({ state: "idle" });
  }, []);

  return { status, finished, run, cancel };
}
