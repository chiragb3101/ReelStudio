"use client";

import { useState } from "react";
import type { Segment } from "@/core/timeline";
import type { Graphic, GraphicKind } from "@/core/types";
import { useMaker } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { Button, Dialog, Icon, IconButton, Notice, useErrorText } from "./kit";
import { SceneThumb } from "./scene";

const KINDS: { value: GraphicKind | "none"; label: string; least: number; most: number }[] = [
  { value: "words", label: "Words", least: 0, most: 0 },
  { value: "number", label: "Number", least: 1, most: 1 },
  { value: "list", label: "List", least: 2, most: 5 },
  { value: "versus", label: "Versus", least: 2, most: 2 },
  { value: "chart", label: "Chart", least: 2, most: 5 },
  { value: "flow", label: "Steps", least: 2, most: 4 },
  { value: "none", label: "None", least: 0, most: 0 },
];

/** Change a shot's motion graphic, by asking or by hand. */
export function GraphicSheet({ segment, close }: { segment: Segment; close: () => void }) {
  // Its own, so a change here leaves voices and pictures under way alone. Closing the sheet stops it.
  const maker = useMaker();
  const { ai, updateShot } = useStudio();
  const { shot } = segment;
  const { graphic } = shot;
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const kind = KINDS.find((k) => k.value === (graphic?.kind ?? "none"));
  const valued = graphic?.kind === "number" || graphic?.kind === "chart";
  const set = (patch: Partial<Graphic>) => updateShot(shot.id, (s) => (s.graphic ? { graphic: { ...s.graphic, ...patch } } : {}));
  const setItem = (i: number, patch: Partial<Graphic["items"][number]>) =>
    graphic && set({ items: graphic.items.map((item, j) => (i === j ? { ...item, ...patch } : item)) });

  function pick({ value, least, most }: (typeof KINDS)[number]) {
    if (value === "none") {
      // With nothing else to show, the line still stands as a text card.
      updateShot(shot.id, { graphic: null, card: !shot.clipId });
      return;
    }
    const items = (graphic?.items ?? []).slice(0, most);
    while (items.length < least) items.push({ text: "", value: 0 });
    updateShot(shot.id, {
      graphic: {
        prefix: "",
        suffix: "",
        ...graphic,
        kind: value,
        items,
        title: graphic?.title || (value === "words" ? shot.line : ""),
      },
    });
  }
  async function ask() {
    setBusy(true);
    setError("");
    try {
      if (await maker.regraphic(shot, wish)) setWish("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      title="Graphic"
      onClose={close}
    >
      {segment.kind === "scene" && <SceneThumb segment={segment} className="mx-auto mb-4 h-[30dvh] rounded-2xl" />}
      {ai && shot.line.trim() && (
        <form
          className="mb-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (wish.trim().length > 1) void ask();
          }}
        >
          <label className="block text-sm text-soft">
            Ask for a change
            <input
              className="field mt-2"
              maxLength={400}
              value={wish}
              readOnly={busy}
              placeholder="Show it as three steps"
              onChange={(e) => setWish(e.target.value)}
            />
          </label>
          <Button type="submit" className="mt-3 w-full" variant="primary" busy={busy} disabled={wish.trim().length < 2}>
            Change it
          </Button>
          {error && <Notice tone="error">{error}</Notice>}
        </form>
      )}
      <fieldset disabled={busy}>
        <div role="group" aria-label="Kind of graphic" className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.value}
              aria-pressed={k === kind}
              className="min-h-11 rounded-full bg-mist px-4 text-sm aria-pressed:bg-ink aria-pressed:text-white"
              onClick={() => pick(k)}
            >
              {k.label}
            </button>
          ))}
        </div>
        {graphic && kind && (
          <div className="mt-4 grid gap-2">
            {graphic.kind !== "number" && (
              <input
                aria-label={graphic.kind === "words" ? "Words" : "Heading"}
                placeholder={graphic.kind === "words" ? "What it says" : "Heading, if it needs one"}
                className="field"
                maxLength={140}
                value={graphic.title}
                onChange={(e) => set({ title: e.target.value })}
              />
            )}
            {graphic.items.map((item, i) => (
              <div key={i} className="flex gap-2">
                <input
                  aria-label={`Part ${i + 1}`}
                  placeholder={graphic.kind === "number" ? "What it counts" : `Part ${i + 1}`}
                  className="field min-w-0 flex-1"
                  maxLength={80}
                  value={item.text}
                  onChange={(e) => setItem(i, { text: e.target.value })}
                />
                {valued && (
                  <input
                    key={`${shot.id}-${i}`}
                    type="number"
                    step="any"
                    aria-label={`Value ${i + 1}`}
                    className="field w-28!"
                    defaultValue={item.value}
                    onChange={(e) => Number.isFinite(e.target.valueAsNumber) && setItem(i, { value: e.target.valueAsNumber })}
                  />
                )}
                {graphic.items.length > kind.least && (
                  <IconButton
                    label={`Remove part ${i + 1}`}
                    className="text-soft"
                    onClick={() => set({ items: graphic.items.filter((_, j) => j !== i) })}
                  >
                    <Icon name="close" />
                  </IconButton>
                )}
              </div>
            ))}
            {valued && (
              <div className="flex gap-2">
                <input aria-label="Before the value" placeholder="Before, like $" className="field" maxLength={4} value={graphic.prefix} onChange={(e) => set({ prefix: e.target.value })} />
                <input aria-label="After the value" placeholder="After, like %" className="field" maxLength={8} value={graphic.suffix} onChange={(e) => set({ suffix: e.target.value })} />
              </div>
            )}
            {graphic.items.length < kind.most && (
              <Button variant="quiet" className="-ml-5 justify-self-start" onClick={() => set({ items: [...graphic.items, { text: "", value: 0 }] })}>
                <Icon name="plus" />
                Add a part
              </Button>
            )}
          </div>
        )}
      </fieldset>
    </Dialog>
  );
}
