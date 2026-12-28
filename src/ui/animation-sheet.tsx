"use client";

import { useState } from "react";
import type { Segment } from "@/core/timeline";
import type { Layout } from "@/core/types";
import { useStudio } from "@/state/studio";
import { useWorkshop } from "@/state/workshop";
import { Button, Dialog, Notice, useErrorText } from "./kit";
import { SceneThumb } from "./scene";

const LAYOUT_NAMES: Record<Layout, string> = {
  full: "Only me",
  over: "Around me",
  below: "Below me",
  above: "Above me",
  behind: "Behind me",
  corner: "Me in a corner",
};
const ORDER: Layout[] = ["full", "over", "behind", "below", "above", "corner"];

/** A frame in miniature: the animation in grey, the person in black. "scene" has nobody in it. */
export function LayoutIcon({ layout, light = false }: { layout: Layout | "scene"; light?: boolean }) {
  const person = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="currentColor">
      <circle cx="0" cy="-9" r="6" />
      <path d="M-11 12a11 11 0 0 1 22 0z" />
    </g>
  );
  const paint = "fill-soft/40";
  return (
    <svg aria-hidden="true" viewBox="0 0 36 64" className="h-14 w-8 overflow-hidden rounded-md border-2 border-current">
      {layout === "below" && <rect className={paint} y="32" width="36" height="32" />}
      {layout === "above" && <rect className={paint} width="36" height="32" />}
      {(layout === "behind" || layout === "corner" || layout === "scene") && <rect className={paint} width="36" height="64" />}
      {layout === "scene" && (
        <g fill="currentColor">
          <rect x="8" y="16" width="20" height="5" rx="2" />
          <circle cx="18" cy="36" r="8" />
        </g>
      )}
      {layout === "over" && light && <rect className={paint} x="3" y="20" width="11" height="6" rx="2" />}
      {layout === "over" && !light && (
        <g className={paint}>
          <rect x="4" y="6" width="28" height="8" rx="2" />
          <rect x="4" y="50" width="18" height="6" rx="2" />
        </g>
      )}
      {layout === "scene" ? null : layout === "corner" ? person(10, 50, 0.6) : layout === "below" ? person(18, 20, 1) : layout === "above" ? person(18, 52, 1) : person(18, 52, layout === "behind" ? 1.2 : 1.5)}
    </svg>
  );
}

/** Change what is animated in a shot by asking, and where it goes around the person. */
export function AnimationSheet({ segment, close }: { segment: Segment; close: () => void }) {
  const { updateShot } = useStudio();
  const { remake, busy } = useWorkshop();
  const { shot } = segment;
  const working = busy(shot.id);
  const [wish, setWish] = useState("");
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const layout = shot.layout ?? "full";
  const together = !!shot.clipId;
  // Something that is not on screen cannot be changed, only made anew.
  const changing = !!shot.art && !(together && layout === "full");

  async function ask() {
    const text = wish.trim();
    if (text.length < 2) return;
    setError("");
    setWish("");
    try {
      if (shot.art && changing) await remake(shot.id, text);
      // Nothing there yet: what they ask for is what gets made.
      else updateShot(shot.id, { visual: text, planned: shot.line, card: false, ...(together ? (layout === "full" ? { layout: "over" } : {}) : shot.picture ? {} : { role: "graphic" }) });
    } catch (e) {
      setWish((now) => now || text);
      setError(errorText(e));
    }
  }
  return (
    <Dialog open title="Animation" onClose={close}>
      <div className="relative mx-auto mb-4 w-fit">
        <SceneThumb segment={segment} className="h-[34dvh] rounded-2xl" />
        {working && (
          <p role="status" className="absolute inset-0 grid place-content-center justify-items-center gap-3 rounded-2xl bg-white/85 text-sm">
            <span className="spinner" />
            Animating…
          </p>
        )}
      </div>
      {together && (
        <div role="group" aria-label="Where it goes" className="mb-5 grid grid-cols-3 gap-2">
          {ORDER.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={l === layout}
              className="grid justify-items-center gap-2 rounded-2xl bg-mist px-1 py-3 text-sm aria-pressed:bg-ink aria-pressed:text-white"
              onClick={() =>
                updateShot(shot.id, (s) => ({ layout: l, planned: s.line, visual: s.visual?.trim() ? s.visual : "What the line says, shown with objects in the style of this reel." }))
              }
            >
              <LayoutIcon layout={l} />
              {LAYOUT_NAMES[l]}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label className="block text-sm text-soft">
          {changing ? "What should change?" : "What should it show?"}
          <input
            className="field mt-2"
            maxLength={400}
            value={wish}
            placeholder="Make the phone bigger, slower at the end"
            onChange={(e) => setWish(e.target.value)}
          />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" size="lg" className="mt-4 w-full" variant="primary" disabled={working || wish.trim().length < 2}>
          {changing ? "Change it" : "Animate it"}
        </Button>
      </form>
    </Dialog>
  );
}
