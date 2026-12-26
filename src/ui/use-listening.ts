"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { withScriptSpelling } from "@/core/captions";
import { clipSound, estimateCaptions, hearCaptions, type ListenProgress } from "@/core/listen";
import type { Shot } from "@/core/types";
import { useStudio } from "@/state/studio";

export type Listening =
  | { state: "idle" }
  | { state: "working"; progress: ListenProgress; done: number; total: number }
  | { state: "failed" };

/** The best guess at what was said: hand corrections first, then the script. */
const expected = (s: Shot) => {
  const shown = s.captions?.words.map((w) => w.text).join(" ") ?? "";
  return s.captions?.source === "edited" ? shown : s.line.trim() || shown;
};

/** Replaces estimated captions with ones timed to the recorded voice. */
export function useListening() {
  const { peek, clips, updateShot } = useStudio();
  const [status, setStatus] = useState<Listening>({ state: "idle" });
  /** A run finished: whatever is still estimated had nothing to hear. */
  const [finished, setFinished] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      abort.current?.abort();
      abort.current = null;
    },
    [],
  );

  /** Bring captions up to date with lines rewritten since they were made. */
  const refresh = useCallback(async () => {
    for (const s of peek().shots) {
      const clip = s.clipId ? clips.get(s.clipId) : undefined;
      if (!clip || !s.line.trim() || s.captions?.source === "edited" || s.captions?.line === s.line) continue;
      const captions =
        s.captions?.source === "heard"
          ? { ...s.captions, words: withScriptSpelling(s.captions.words, s.line), line: s.line }
          : await estimateCaptions(clip, s.line);
      if (captions) updateShot(s.id, (now) => (now.captions === s.captions ? { captions } : {}));
    }
  }, [peek, clips, updateShot]);

  const run = useCallback(
    async (which: (s: Shot) => boolean) => {
      if (abort.current) return;
      const control = new AbortController();
      abort.current = control;
      try {
        const jobs: Shot[] = [];
        for (const s of peek().shots) {
          const clip = s.clipId ? clips.get(s.clipId) : undefined;
          if (clip && !s.voiceOver && which(s) && (await clipSound(clip)).speech.length) jobs.push(s);
        }
        for (const [done, shot] of jobs.entries()) {
          const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
          if (!clip) continue;
          const report = (progress: ListenProgress) =>
            setStatus({ state: "working", progress, done, total: jobs.length });
          report({ phase: "listening" });
          const captions = await hearCaptions(
            clip,
            expected(shot),
            peek().language,
            control.signal,
            report,
          );
          const now = peek().shots.find((s) => s.id === shot.id);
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
    [peek, clips, updateShot],
  );

  const cancel = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setStatus({ state: "idle" });
  }, []);

  return { status, finished, refresh, run, cancel };
}
