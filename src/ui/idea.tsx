"use client";

import { TONES, type Tone } from "@/core/types";
import type { Making } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { ActionBar, Button, Icon, Notice, StepHead } from "./kit";
import { SceneThumb } from "./scene";

const TONE_NAMES: Record<Tone, string> = {
  direct: "Straight to it",
  story: "Tell a story",
  teach: "Teach me",
  provoke: "Challenge me",
  chatty: "Like a friend",
  rally: "Get us moving",
};

/** Where a reel starts: one idea, and the app does the rest. */
export function Idea({
  error,
  onMake,
  onWrite,
  onVideo,
}: {
  error: string;
  onMake: () => void;
  onWrite: () => void;
  onVideo: () => void;
}) {
  const { project, update } = useStudio();
  const { idea, tone } = project;
  return (
    <div className="page">
      <StepHead title="What’s your idea?" />
      <textarea
        aria-label="Your idea"
        rows={4}
        maxLength={4000}
        value={idea}
        placeholder="Why your first hour decides your day"
        onChange={(e) => update({ idea: e.target.value })}
        className="field min-h-40 resize-none rounded-3xl! p-6! text-xl! leading-8"
      />
      <div role="group" aria-label="Tone" className="mt-4 flex flex-wrap gap-2">
        {TONES.map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={t === tone}
            className="min-h-11 rounded-full bg-mist px-4 text-sm aria-pressed:bg-ink aria-pressed:text-white"
            onClick={() => update({ tone: t })}
          >
            {TONE_NAMES[t]}
          </button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="mt-6 -ml-5 flex flex-wrap">
        <Button variant="quiet" onClick={onWrite}>
          <Icon name="text" />
          Write it myself
        </Button>
        <Button variant="quiet" onClick={onVideo}>
          <Icon name="upload" />I have a video
        </Button>
      </div>
      <ActionBar>
        <Button variant="primary" size="lg" disabled={idea.trim().length < 3} onClick={onMake}>
          Make my reel
        </Button>
      </ActionBar>
    </div>
  );
}

/** The reel filling in, scene by scene. Everything shown is really there. */
export function MakingReel({ making, stop }: { making: Making; stop: () => void }) {
  const { timeline } = useStudio();
  const writing = making.stage === "writing";
  const fraction = writing ? 0 : making.total ? making.done / making.total : 1;
  return (
    <div className="page">
      <StepHead title="Making your reel" aside={writing ? "Writing" : `${making.done} of ${making.total}`} />
      <div
        role="progressbar"
        aria-label="Making your reel"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={writing ? undefined : Math.round(fraction * 100)}
        className="mb-6 h-1 overflow-hidden rounded-full bg-rule"
      >
        <span
          className={`block h-full rounded-full bg-ink transition-[width] duration-500 ${writing ? "w-1/4 animate-pulse" : ""}`}
          style={writing ? undefined : { width: `${Math.max(4, fraction * 100)}%` }}
        />
      </div>
      <ol aria-label="Scenes" className="grid grid-cols-3 gap-2">
        {writing
          ? Array.from({ length: 6 }, (_, i) => (
              <li key={i} aria-hidden="true" className="aspect-9/16 animate-pulse rounded-2xl bg-mist" style={{ animationDelay: `${i * 150}ms` }} />
            ))
          : timeline.segments.map((s) => (
              <li key={s.shot.id} className="aspect-9/16 animate-rise overflow-hidden rounded-2xl bg-stage" style={{ animationDelay: `${s.index * 80}ms` }}>
                <span className="sr-only">{s.shot.line}</span>
                {s.kind !== "clip" && <SceneThumb segment={s} className="size-full" />}
              </li>
            ))}
      </ol>
      <ActionBar>
        <Button size="lg" onClick={stop}>
          Stop
        </Button>
      </ActionBar>
    </div>
  );
}
