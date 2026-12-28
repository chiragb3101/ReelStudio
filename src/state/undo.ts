import { useState } from "react";
import { withoutLost } from "@/core/project";
import type { Project } from "@/core/types";
import { useStudio } from "./studio";

/** Everything a request can change. What the app makes from it by itself, such as scenes and voices, is left out. */
const mark = (p: Project) =>
  JSON.stringify([
    p.shots.map((s) => ({ ...s, art: null, voice: null, picture: null, captions: null, coached: null })),
    p.style, p.cover, p.postText, p.music, p.language, p.brief?.outline, p.brief?.hooks,
  ]);

/** One way back from the last thing that was asked for, until something else is changed. */
export function useUndo() {
  const { project, peek, clips, update } = useStudio();
  const [held, hold] = useState<{ before: Project; after: string } | null>(null);
  const live = !!held && mark(project) === held.after;
  return {
    /** The reel as it was before that change. */
    before: live ? held.before : null,
    /** Does something that `undo` can take back. Resolves to whether it worked. */
    keep: async (work: () => Promise<boolean>): Promise<boolean> => {
      const before = peek();
      const done = await work();
      const after = mark(peek());
      if (done && after !== mark(before)) hold({ before, after });
      return done;
    },
    undo: live
      ? () => {
          const { shots, style, cover, postText, music, language, brief } = held.before;
          hold(null);
          update((p) => ({
            // Footage of a line that was dropped may be gone from this device by now.
            shots: shots.map((s) => withoutLost(s, clips)),
            style, cover, postText, language, music: music ?? null,
            ...(p.brief ? { brief: { ...p.brief, ...(brief?.outline ? { outline: brief.outline } : {}), ...(brief?.hooks ? { hooks: brief.hooks } : {}) } } : {}),
          }));
        }
      : null,
  };
}
export type Undo = ReturnType<typeof useUndo>;
