"use client";

import { useEffect, useRef, useState } from "react";
import { retime, wordsWithin } from "@/core/captions";
import { captionByHand, LANGUAGES } from "@/core/listen";
import type { Segment } from "@/core/timeline";
import { FPS, MAX_REEL_SECONDS, type CaptionLook, type Shot, type Word } from "@/core/types";
import { useStudio } from "@/state/studio";
import {
  ActionBar,
  Button,
  Icon,
  Notice,
  Poster,
  Segmented,
  Slider,
  StepHead,
  timecode,
  Toggle,
} from "./kit";
import { Monitor, usePlayback, usePlayhead, type Playback } from "./player";
import { useRewards } from "./rewards";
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
    <ol ref={strip} aria-label="Shots in your reel" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] md:mx-0 md:px-1">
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
              className="relative block h-16 w-full overflow-hidden rounded-2xl aria-[current]:ring-4 aria-[current]:ring-ink md:h-20"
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
                <span className="grid h-full place-items-center overflow-hidden bg-white px-2 pt-5 pb-1 font-reel text-xs leading-none font-bold">
                  <span className="line-clamp-2">{s.shot.line}</span>
                </span>
              )}
              <span
                className={`absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full font-display text-sm font-extrabold ${active ? "bg-signal" : "bg-white"}`}
              >
                {s.index + 1}
              </span>
              {clip && (
                <span className="absolute right-1.5 bottom-1.5 rounded-full bg-stage/85 px-1.5 text-xs font-semibold text-white tabular-nums">
                  {(s.frames / FPS).toFixed(1)}s
                </span>
              )}
              {at >= 0 && at < 1 && (
                <span className="absolute inset-y-0 w-1 rounded-full bg-rec ring-2 ring-white" style={{ left: `${at * 100}%` }} />
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function CaptionText({ shot }: { shot: Shot }) {
  const { clips, updateShot } = useStudio();
  const shown = wordsWithin(shot.captions?.words ?? [], shot.trimStart, shot.trimEnd);
  const text = shown.map((w) => w.text).join(" ");
  // While typing, keep re-timing from the words as they were, so edits do not compound.
  const [draft, setDraft] = useState<{ text: string; base: Word[] } | null>(null);
  const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
  if (!clip) return null;

  const change = async (next: string, base: Word[]) => {
    setDraft({ text: next, base });
    if (base.length) {
      updateShot(shot.id, (s) => {
        const all = s.captions?.words ?? [];
        const inside = wordsWithin(all, s.trimStart, s.trimEnd);
        const outside = all.filter((w) => !inside.includes(w));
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
        className="field mt-2 resize-none"
      />
    </label>
  );
}

type Tool = "words" | "trim" | "shot";

/** Keeps an emptied card in the reel while it is being retyped. */
function CardText({ shot }: { shot: Shot }) {
  const { updateShot } = useStudio();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="block text-sm font-semibold">
      Text on the card
      <textarea
        rows={3}
        value={draft ?? shot.line}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value.trim()) updateShot(shot.id, { line: e.target.value });
        }}
        onBlur={() => setDraft(null)}
        className="field mt-2 resize-none"
      />
    </label>
  );
}

function ShotPanel({
  tool,
  shot,
  onTrim,
  onMove,
}: {
  onMove: () => void;
  tool: Tool;
  shot: Shot;
  onTrim: (edge: "start" | "end") => void;
}) {
  const { clips, project, update, updateShot, setStep, setFocusShot } = useStudio();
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
    onMove();
    update({ shots });
  };
  const others = project.shots.filter(filmed);
  const landscape = clip && clip.width / clip.height > 9 / 16 + 0.02;
  const tall = clip && clip.width / clip.height < 9 / 16 - 0.02;

  if (tool === "words")
    return clip ? (
      <CaptionText shot={shot} />
    ) : (
      <CardText shot={shot} />
    );
  if (tool === "trim")
    return clip ? (
      <Trim
        key={clip.id}
        clip={clip}
        shot={shot}
        onChange={(patch, edge) => {
          updateShot(shot.id, patch);
          onTrim(edge);
        }}
      />
    ) : (
      <p className="py-4 text-center text-soft">A text card stays up just long enough to read. Nothing to trim.</p>
    );
  return (
    <div className="grid gap-4">
      {clip && (landscape || tall) && (
        <div className="grid gap-3">
          <Segmented
            label="Framing"
            value={shot.framing}
            options={[
              { value: "fill", label: "Fill the screen" },
              { value: "fit", label: "Show it all" },
            ]}
            onChange={(framing) => updateShot(shot.id, { framing })}
          />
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
      <div className="flex gap-2 *:flex-1">
        <Button aria-label="Move shot earlier" disabled={others[0]?.id === shot.id} onClick={() => swap(-1)}>
          <Icon name="back" />
          Earlier
        </Button>
        <Button aria-label="Move shot later" disabled={others.at(-1)?.id === shot.id} onClick={() => swap(1)}>
          Later
          <Icon name="arrow" />
        </Button>
      </div>
      <Button
        onClick={() => {
          setFocusShot(shot.id);
          setStep("shoot");
        }}
      >
        <Icon name="camera" />
        {clip ? "Film or replace this shot" : "Film this instead"}
      </Button>
    </div>
  );
}

function LookPanel({ onListen, busy }: { onListen: () => void; busy: boolean }) {
  const { project, update } = useStudio();
  const { style } = project;
  const set = (patch: Partial<typeof style>) => update((p) => ({ style: { ...p.style, ...patch } }));
  return (
    <div>
      <Toggle label="Show captions" checked={style.captionsOn} onChange={(captionsOn) => set({ captionsOn })} />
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
                className="mt-1 block min-h-11 w-full rounded-full bg-mist px-4 text-base font-normal"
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
      <fieldset className="mt-3">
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
                className="size-8 rounded-full border border-soft peer-checked:ring-3 peer-checked:ring-ink peer-checked:ring-offset-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#1861bb]"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Toggle label="Zoom in on every other shot" checked={style.punchIn} onChange={(punchIn) => set({ punchIn })} />
    </div>
  );
}

export function CutStep() {
  const { project, clips, timeline, setStep, update } = useStudio();
  const { cheer, advance } = useRewards();
  const [tool, setTool] = useState<Tool | "style">("words");
  const playback = usePlayback();
  const { status, finished, refresh, run, cancel } = useListening();
  const segments = timeline.segments;
  const atPlayhead = usePlayhead(
    playback,
    (p) => segments.find((s) => p.frame >= s.startFrame && p.frame < s.startFrame + s.frames)?.shot.id,
  );
  const selected = segments.find((s) => s.shot.id === atPlayhead) ?? segments[0];
  const seen = project.checked ?? [];
  const current = useRef<Segment | undefined>(undefined);
  // A shot counts as checked once it has been played past its middle.
  useEffect(
    () => {
      const stop = playback.subscribe(() => {
        const { playing, frame } = playback.state;
        const s = segments.find((x) => frame >= x.startFrame && frame < x.startFrame + x.frames);
        if (!playing || !s || frame < s.startFrame + s.frames / 2 || current.current === s) return;
        current.current = s;
        update(({ checked: ids = [] }) => (ids.includes(s.shot.id) ? {} : { checked: [...ids, s.shot.id] }));
      });
      return () => void stop();
    },
    [playback, segments, update],
  );
  const checked = segments.filter((s) => seen.includes(s.shot.id)).length;
  const watched = segments.length > 0 && checked === segments.length;
  const cheered = useRef(watched);
  useEffect(() => {
    if (!watched || cheered.current) return;
    cheered.current = true;
    cheer("Every shot checked");
  }, [watched, cheer]);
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
  const byHand = (s: Shot) => s.captions?.source === "edited";
  const listen = () => void run((s) => !byHand(s));
  /** Asked for outright: may redo hand-made captions too, once that is confirmed. */
  const listenAgain = () => {
    const redo =
      project.shots.some(byHand) &&
      window.confirm("Replace the captions you corrected by hand too? Cancel keeps them.");
    void run((s) => redo || !byHand(s));
  };
  const wordless = project.shots.some((s) => s.clipId && clips.get(s.clipId)?.hasAudio && !s.captions?.words.length);

  if (!selected) {
    return (
      <div className="px-4 md:px-0">
        <StepHead title="Cut it">There’s nothing to cut yet.</StepHead>
        <Button variant="dark" size="lg" className="w-full" onClick={() => setStep("shoot")}>
          <Icon name="camera" />
          Film something
        </Button>
      </div>
    );
  }
  return (
    <div className="grid grow grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_1fr] md:grid-cols-[330px_minmax(0,1fr)] md:grid-rows-none md:items-start md:gap-10">
      <div className="px-4 pb-3 md:sticky md:top-6 md:px-0">
        <Monitor playback={playback} />
      </div>
      <div className="flex min-w-0 flex-col max-md:contents">
        <div className="min-w-0 px-4 max-md:order-first md:px-0">
          <StepHead
            title="Cut it"
            compact
            meter={{ value: checked / segments.length, label: `${checked} of ${segments.length} checked` }}
          >
            {watched ? "You’ve seen every shot. Happy with it?" : `It’s already joined up. Watch each shot${project.wins?.includes("cut") ? "." : " to close this arc."}`}
          </StepHead>
        </div>
        <div className="flex min-w-0 grow flex-col">
          <div className="min-w-0 px-4 pb-3 md:px-0">
            <Filmstrip
              playback={playback}
              selected={selected.shot.id}
              onSelect={(s) => playback.player?.seek(s.startFrame)}
            />
            {left > 0 && (
              <p className="mt-1 text-sm text-umber">
                {left === 1 ? "1 line isn’t" : `${left} lines aren’t`} in the reel because nothing was filmed.
              </p>
            )}
          </div>
          <section aria-label={`Shot ${selected.index + 1}`} className="sheet">
            <Segmented<Tool | "style">
              label="Tools"
              value={tool}
              options={[
                { value: "words", label: "Words" },
                { value: "trim", label: "Trim" },
                { value: "shot", label: "Shot" },
                { value: "style", label: "Style" },
              ]}
              onChange={setTool}
            />
            <div className="mt-4">
              {tool === "style" ? (
                <LookPanel busy={status.state === "working"} onListen={listenAgain} />
              ) : (
                <ShotPanel
                  key={selected.shot.id}
                  tool={tool}
                  shot={selected.shot}
                  onMove={() => (pending.current = { id: selected.shot.id, edge: "start" })}
                  onTrim={(edge) => (pending.current = { id: selected.shot.id, edge })}
                />
              )}
            </div>
            <div className="mt-2">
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
                <Notice tone="error" action={<Button className="bg-white!" onClick={listen}>Try again</Button>}>
                  {wordless
                    ? "We couldn’t listen to your video. Try again, or type the captions under Words."
                    : "Captions couldn’t be matched to your voice. They’re timed by estimate and still work."}
                </Notice>
              )}
              {status.state === "idle" && rough && tool === "words" && (
                <Notice tone="info" action={<Button className="bg-white!" onClick={listen}>Match to my voice</Button>}>
                  Caption timing is a good guess. To match your voice exactly, download 80 MB once.
                </Notice>
              )}
            </div>
            <ActionBar>
              <Button variant="primary" size="lg" onClick={() => advance("finish")}>
                Finish it
                <Icon name="arrow" />
              </Button>
            </ActionBar>
          </section>
        </div>
      </div>
    </div>
  );
}
