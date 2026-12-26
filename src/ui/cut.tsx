"use client";

import { useEffect, useRef, useState } from "react";
import { retime } from "@/core/captions";
import { captionByHand, LANGUAGES } from "@/core/listen";
import type { Segment } from "@/core/timeline";
import { FPS, MAX_REEL_SECONDS, type CaptionLook, type Shot, type Word } from "@/core/types";
import { useStudio } from "@/state/studio";
import {
  ActionBar,
  Button,
  Icon,
  IconButton,
  Notice,
  Poster,
  Segmented,
  Slider,
  StepHead,
  Tab,
  timecode,
  Toggle,
} from "./kit";
import { Monitor, usePlayback, usePlayhead, type Playback } from "./player";
import { Trim } from "./trim";
import { useListening } from "./use-listening";

const ACCENTS = [
  { value: "#FFDC32", name: "Yellow" },
  { value: "#7CF29C", name: "Green" },
  { value: "#7FD4FF", name: "Blue" },
  { value: "#FF9BC2", name: "Pink" },
  { value: "#FFFFFF", name: "White" },
];

function Filmstrip({
  playback,
  selected,
  onSelect,
}: {
  playback: Playback;
  selected: string | undefined;
  onSelect: (s: Segment) => void;
}) {
  const { timeline, clips } = useStudio();
  const frame = usePlayhead(playback, (s) => s.frame);
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = strip.current;
    const item = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && item) {
      list.scrollTo({ left: item.offsetLeft - list.clientWidth / 2 + item.clientWidth / 2, behavior: "smooth" });
    }
  }, [selected]);
  return (
    <ol ref={strip} aria-label="Shots in your reel" className="relative flex gap-0.5 overflow-x-auto bg-stage p-1">
      {timeline.segments.map((s) => {
        const clip = s.shot.clipId ? clips.get(s.shot.clipId) : undefined;
        const at = (frame - s.startFrame) / s.frames;
        const active = s.shot.id === selected;
        return (
          <li key={s.shot.id} className="min-w-19 shrink-0" style={{ flexGrow: s.frames, flexBasis: `${s.frames / 3}px` }}>
            <button
              type="button"
              aria-current={active ? "true" : undefined}
              aria-label={`Shot ${s.index + 1}, ${(s.frames / FPS).toFixed(1)} seconds: ${s.shot.line || "no script"}`}
              onClick={() => onSelect(s)}
              className="relative block h-22 w-full overflow-hidden rounded-[3px] outline-offset-[-3px] aria-[current]:ring-3 aria-[current]:ring-signal aria-[current]:ring-inset"
            >
              {clip ? (
                <span className="flex h-full">
                  {Array.from({ length: Math.max(1, Math.round(s.frames / 45)) }, (_, i) => (
                    <span key={i} className="h-full min-w-12 flex-1">
                      <Poster clip={clip} />
                    </span>
                  ))}
                </span>
              ) : (
                <span className="grid h-full place-items-center overflow-hidden bg-signal px-1.5 pt-8 pb-1 font-display text-sm leading-none font-bold">
                  <span className="line-clamp-3">{s.shot.line}</span>
                </span>
              )}
              <span className={`absolute top-0 left-0 ${active ? "" : "[&>span]:bg-stage [&>span]:text-white"}`}>
                <Tab n={s.index + 1} active={active} />
              </span>
              {clip && (
                <span className="absolute right-0 bottom-0 bg-stage px-1.5 py-0.5 font-mono text-xs text-white">
                  {(s.frames / FPS).toFixed(1)}s
                </span>
              )}
              {at >= 0 && at < 1 && (
                <span className="absolute inset-y-0 w-0.5 bg-rec" style={{ left: `${at * 100}%` }} />
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const inTrim = (w: Word, s: Shot) => w.start < s.trimEnd - 0.05 && w.end > s.trimStart + 0.05;

function CaptionText({ shot }: { shot: Shot }) {
  const { clips, updateShot } = useStudio();
  const shown = shot.captions?.words.filter((w) => inTrim(w, shot)) ?? [];
  const text = shown.map((w) => w.text).join(" ");
  // While typing, keep re-timing from the words as they were, so edits do not compound.
  const [draft, setDraft] = useState<{ text: string; base: Word[] } | null>(null);
  const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
  if (!clip) return null;

  const change = async (next: string, base: Word[]) => {
    setDraft({ text: next, base });
    if (base.length) {
      updateShot(shot.id, (s) => {
        const outside = (s.captions?.words ?? []).filter((w) => !inTrim(w, s));
        const words = [
          ...outside.filter((w) => w.end <= s.trimStart + 0.05),
          ...retime(base, next),
          ...outside.filter((w) => w.end > s.trimStart + 0.05),
        ];
        return { captions: { words, source: "edited", line: s.line } };
      });
      return;
    }
    const captions = await captionByHand(clip, next, { start: shot.trimStart, end: shot.trimEnd });
    updateShot(shot.id, { captions });
  };

  return (
    <label className="block text-sm font-semibold">
      Captions
      <textarea
        rows={3}
        value={draft?.text ?? text}
        placeholder="No words heard. Type some to show them on screen."
        onFocus={() => setDraft({ text, base: shown })}
        onChange={(e) => void change(e.target.value, draft?.base ?? shown)}
        onBlur={() => setDraft(null)}
        className="mt-1 block w-full resize-y rounded-sm border border-rule bg-white p-3 text-base font-normal"
      />
    </label>
  );
}

function ShotPanel({
  shot,
  number,
  onTrim,
}: {
  shot: Shot;
  number: number;
  onTrim: (edge: "start" | "end") => void;
}) {
  const { clips, project, update, updateShot, setStep } = useStudio();
  const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
  const at = project.shots.findIndex((s) => s.id === shot.id);
  const filmed = (s: Shot) => (s.clipId && clips.has(s.clipId)) || s.card;
  const swap = (by: 1 | -1) => {
    // Step over shots that are not in the cut, so one press always moves it visibly.
    let to = at + by;
    while (project.shots[to] && !filmed(project.shots[to])) to += by;
    if (!project.shots[to]) return;
    const shots = [...project.shots];
    const [moved] = shots.splice(at, 1);
    shots.splice(to, 0, moved);
    update({ shots });
  };
  const others = project.shots.filter(filmed);
  const landscape = clip && clip.width / clip.height > 9 / 16 + 0.02;
  const tall = clip && clip.width / clip.height < 9 / 16 - 0.02;

  return (
    <section aria-label={`Shot ${number}`} className="border border-rule bg-white">
      <div className="flex items-center gap-3 border-b border-rule pr-2">
        <span className="pl-[3px]">
          <Tab n={number} active />
        </span>
        <p className="flex-1 truncate py-3 font-semibold">{shot.line || "Your video"}</p>
        <IconButton label="Move shot earlier" disabled={others[0]?.id === shot.id} onClick={() => swap(-1)}>
          <Icon name="back" />
        </IconButton>
        <IconButton label="Move shot later" disabled={others.at(-1)?.id === shot.id} onClick={() => swap(1)}>
          <Icon name="arrow" />
        </IconButton>
      </div>
      <div className="grid gap-5 p-4">
        {clip ? (
          <>
            <CaptionText shot={shot} />
            <Trim
              key={clip.id}
              clip={clip}
              shot={shot}
              onChange={(patch, edge) => {
                updateShot(shot.id, patch);
                onTrim(edge);
              }}
            />
            {(landscape || tall) && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-sm font-semibold">Framing</p>
                  <Segmented
                    label="Framing"
                    value={shot.framing}
                    options={[
                      { value: "fill", label: "Fill the screen" },
                      { value: "fit", label: "Show it all" },
                    ]}
                    onChange={(framing) => updateShot(shot.id, { framing })}
                  />
                </div>
                {shot.framing === "fill" && (
                  <Slider
                    label={landscape ? "Slide left or right" : "Slide up or down"}
                    value={shot.focus}
                    min={0}
                    max={1}
                    step={0.01}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(focus) => updateShot(shot.id, { focus })}
                  />
                )}
              </div>
            )}
          </>
        ) : (
          <label className="block text-sm font-semibold">
            Text on the card
            <textarea
              rows={2}
              value={shot.line}
              onChange={(e) => updateShot(shot.id, { line: e.target.value })}
              className="mt-1 block w-full resize-y rounded-sm border border-rule bg-white p-3 text-base font-normal"
            />
          </label>
        )}
        <div className="-mt-2 -ml-4">
          <Button variant="quiet" onClick={() => setStep("shoot")}>
            <Icon name="camera" />
            {clip ? "Film or replace this shot" : "Film this instead"}
          </Button>
        </div>
      </div>
    </section>
  );
}

function LookPanel({ onListen, busy }: { onListen: () => void; busy: boolean }) {
  const { project, update } = useStudio();
  const { style } = project;
  const set = (patch: Partial<typeof style>) => update((p) => ({ style: { ...p.style, ...patch } }));
  return (
    <section aria-label="Look" className="border border-rule bg-white p-4">
      <h2 className="mb-1 font-display text-2xl font-bold">Look</h2>
      <Toggle label="Captions" checked={style.captionsOn} onChange={(captionsOn) => set({ captionsOn })} />
      {style.captionsOn && (
        <div className="grid gap-4 pt-2 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Segmented<CaptionLook>
              label="Caption style"
              value={style.look}
              options={[
                { value: "marker", label: "Marker" },
                { value: "block", label: "Block" },
                { value: "plain", label: "Plain" },
              ]}
              onChange={(look) => set({ look })}
            />
          </div>
          <Slider
            label="Caption height"
            value={1 - style.captionY}
            min={0.15}
            max={0.85}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => set({ captionY: 1 - v })}
          />
          <Slider
            label="Caption size"
            value={style.captionScale}
            min={0.7}
            max={1.5}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(captionScale) => set({ captionScale })}
          />
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
            <label className="flex-1 basis-40 text-sm font-semibold">
              Spoken language
              <select
                value={project.language}
                onChange={(e) => update({ language: e.target.value })}
                className="mt-1 block min-h-11 w-full rounded-sm border border-rule bg-white px-3 text-base font-normal"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <Button disabled={busy} onClick={onListen}>
              Match captions to my voice
            </Button>
          </div>
        </div>
      )}
      <fieldset className="mt-3 border-t border-rule pt-3">
        <legend className="float-left mr-4 py-3 text-sm font-semibold">Colour</legend>
        <div className="flex justify-end">
          {ACCENTS.map((a) => (
            <label key={a.value} title={a.name} className="grid size-11 cursor-pointer place-items-center">
              <input
                type="radio"
                name="accent"
                className="peer sr-only"
                checked={style.accent === a.value}
                onChange={() => set({ accent: a.value })}
                aria-label={a.name}
              />
              <span
                style={{ background: a.value }}
                className="size-8 rounded-sm border border-soft peer-checked:ring-3 peer-checked:ring-ink peer-checked:ring-offset-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#1861bb]"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Toggle label="Zoom in on every other shot" checked={style.punchIn} onChange={(punchIn) => set({ punchIn })} />
    </section>
  );
}

export function CutStep() {
  const { project, clips, timeline, setStep } = useStudio();
  const playback = usePlayback();
  const { status, finished, refresh, run, cancel } = useListening();
  const segments = timeline.segments;
  const atPlayhead = usePlayhead(
    playback,
    (p) => segments.find((s) => p.frame >= s.startFrame && p.frame < s.startFrame + s.frames)?.shot.id,
  );
  const selected = segments.find((s) => s.shot.id === atPlayhead) ?? segments[0];
  const pending = useRef<{ id: string; edge: "start" | "end" } | null>(null);

  // After a trim lands on the timeline, show the frame at the edge being moved.
  useEffect(() => {
    const p = pending.current;
    const s = p && timeline.segments.find((x) => x.shot.id === p.id);
    pending.current = null;
    if (p && s) playback.player?.seek(p.edge === "start" ? s.startFrame : s.startFrame + s.frames - 1);
  }, [timeline, playback]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // About 80 MB on first use: fine on a computer, a choice on a phone.
    const phone = window.matchMedia("(pointer: coarse)").matches;
    void refresh()
      .catch(() => undefined)
      .then(() => {
        if (!phone) return run((s) => !s.captions || s.captions.source === "estimated");
      });
  }, [refresh, run]);

  const rough =
    !finished &&
    project.shots.some(
      (s) =>
        s.clipId &&
        clips.get(s.clipId)?.hasAudio &&
        (!s.captions || s.captions.source === "estimated"),
    );
  const left = project.shots.filter((s) => s.line.trim() && !segments.some((x) => x.shot.id === s.id)).length;
  const listen = () => void run(() => true);

  if (!selected) {
    return (
      <>
        <StepHead title="Cut">There are no shots to cut yet.</StepHead>
        <Button variant="primary" onClick={() => setStep("shoot")}>
          <Icon name="back" />
          Shoot
        </Button>
      </>
    );
  }
  return (
    <>
      <StepHead title="Cut">Already assembled. Fix anything that’s off.</StepHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_320px] md:gap-10">
        <div className="min-w-0 md:order-2">
          <div className="md:sticky md:top-6">
            <Monitor playback={playback} />
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <div>
            <Filmstrip
              playback={playback}
              selected={selected.shot.id}
              onSelect={(s) => playback.player?.seek(s.startFrame)}
            />
            {left > 0 && (
              <p className="mt-2 text-sm text-soft">
                {left === 1 ? "1 line isn’t" : `${left} lines aren’t`} in the reel because nothing was filmed.
              </p>
            )}
          </div>
          {timeline.seconds > MAX_REEL_SECONDS && (
            <Notice tone="error">
              This is {timecode(timeline.seconds)} long. Reels can be up to 3 minutes, so trim something before you
              finish.
            </Notice>
          )}
          {status.state === "working" && (
            <Notice tone="info" action={<Button variant="quiet" onClick={cancel}>Cancel</Button>}>
              {status.progress.phase === "download"
                ? `Getting the caption engine, ${Math.round(status.progress.fraction * 100)}%. This happens once.`
                : `Matching captions to your voice, shot ${status.done + 1} of ${status.total}. You can keep editing.`}
            </Notice>
          )}
          {status.state === "failed" && (
            <Notice tone="error" action={<Button onClick={listen}>Try again</Button>}>
              Captions couldn’t be matched to your voice. They’re timed by estimate and still work; you can correct the
              words below.
            </Notice>
          )}
          {status.state === "idle" && rough && (
            <Notice tone="info" action={<Button onClick={listen}>Match to my voice</Button>}>
              Caption timing is estimated from your script. Matching it to your voice downloads about 80 MB once; your
              video never leaves this device.
            </Notice>
          )}
          <ShotPanel
            key={selected.shot.id}
            shot={selected.shot}
            number={selected.index + 1}
            onTrim={(edge) => (pending.current = { id: selected.shot.id, edge })}
          />
          <LookPanel busy={status.state === "working"} onListen={listen} />
        </div>
      </div>
      <ActionBar>
        <Button variant="quiet" onClick={() => setStep("shoot")}>
          <Icon name="back" />
          Shoot
        </Button>
        <Button variant="primary" size="lg" onClick={() => setStep("finish")}>
          Finish
          <Icon name="arrow" />
        </Button>
      </ActionBar>
    </>
  );
}
