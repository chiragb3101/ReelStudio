"use client";

import { useEffect, useRef, useState } from "react";
import { retime, wordsWithin } from "@/core/captions";
import { captionByHand, LANGUAGES } from "@/core/listen";
import type { Segment } from "@/core/timeline";
import { FPS, MAX_REEL_SECONDS, type CaptionLook, type Lettering, type MadeVoice, type Shot, VOICES, type Word } from "@/core/types";
import { myVoice } from "@/core/ai";
import { DEFAULT_SETUP, relayout } from "@/core/setup";
import { hasScene, needsVoice, plainWords, voiceOf } from "@/core/project";
import { ACCENTS as MADE_ACCENTS, useMaker } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { useWorkshop } from "@/state/workshop";
import { AnimationSheet, LayoutIcon } from "./animation-sheet";
import { DirectChat } from "./chat";
import { GraphicSheet } from "./graphic-sheet";
import {
  ActionBar,
  Button,
  Dialog,
  Icon,
  Notice,
  Poster,
  Row,
  Segmented,
  Slider,
  StepHead,
  timecode,
  Toggle,
  Tools,
  useErrorText,
} from "./kit";
import { Monitor, usePlayback, usePlayhead, type Playback } from "./player";
import { musicName, MusicSheet } from "./music-sheet";
import { ReviewSheet } from "./review-sheet";
import { useRewards } from "./rewards";
import { SceneThumb } from "./scene";
import { RECIPE_NAMES, Tile } from "./setup";
import { Trim } from "./trim";
import { VOICE_NAMES } from "./voice";
import { useListening } from "./use-listening";

const ACCENTS = [
  { value: MADE_ACCENTS.yellow, name: "Yellow" },
  { value: MADE_ACCENTS.amber, name: "Amber" },
  { value: MADE_ACCENTS.green, name: "Green" },
  { value: MADE_ACCENTS.blue, name: "Blue" },
  { value: MADE_ACCENTS.pink, name: "Pink" },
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
    <ol ref={strip} aria-label="Shots in your reel" className="relative -mx-6 flex gap-1 overflow-x-auto px-6 py-1 [scrollbar-width:none]">
      {timeline.segments.map((s) => {
        const clip = s.shot.clipId ? clips.get(s.shot.clipId) : undefined;
        const at = (frame - s.startFrame) / s.frames;
        const active = s.shot.id === selected;
        return (
          <li key={s.shot.id} className="min-w-14 shrink-0" style={{ flexGrow: s.frames, flexBasis: `${s.frames / 3}px` }}>
            <button
              type="button"
              aria-current={active ? "true" : undefined}
              aria-label={`Shot ${s.index + 1}, ${(s.frames / FPS).toFixed(1)} seconds: ${s.shot.line || "no script"}`}
              onClick={() => onSelect(s)}
              className="relative block h-12 w-full overflow-hidden rounded-xl aria-[current]:ring-2 aria-[current]:ring-ink md:h-16"
            >
              {clip ? (
                <span className="flex h-full">
                  {Array.from({ length: Math.max(1, Math.round(s.frames / 45)) }, (_, i) => (
                    <span key={i} className="h-full min-w-12 flex-1">
                      <Poster clip={clip} />
                    </span>
                  ))}
                </span>
              ) : s.kind === "scene" ? (
                <SceneThumb segment={s} className="size-full" />
              ) : (
                <span className="grid h-full place-items-center overflow-hidden bg-butter px-2 text-xs leading-tight">
                  <span className="line-clamp-2">{s.shot.line}</span>
                </span>
              )}
              {at >= 0 && at < 1 && (
                <span className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_#17150f]" style={{ left: `${at * 100}%` }} />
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
    <label>
      <span className="sr-only">Captions</span>
      <textarea
        rows={3}
        value={draft?.text ?? text}
        placeholder="No words heard. Type some to show them on screen."
        onFocus={() => setDraft({ text, base: shown })}
        onChange={(e) => void change(e.target.value, draft?.base ?? shown)}
        onBlur={() => setDraft(null)}
        className="field resize-none"
      />
    </label>
  );
}

type Panel = "words" | "trim" | "shot";

/** What a card shows or a made voice says. Keeps an emptied card in the reel while it is being retyped. */
function CardText({ shot }: { shot: Shot }) {
  const { updateShot } = useStudio();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label>
      <span className="sr-only">{shot.card ? "Text on the card" : "What is said"}</span>
      <textarea
        rows={3}
        value={draft ?? shot.line}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value.trim()) updateShot(shot.id, { line: e.target.value });
        }}
        onBlur={() => setDraft(null)}
        className="field resize-none"
      />
    </label>
  );
}

function ShotPanel({
  tool,
  shot,
  onTrim,
  onMove,
  onGraphic,
  onRedraw,
}: {
  onGraphic: () => void;
  onRedraw: (() => void) | null;
  onMove: () => void;
  tool: Panel;
  shot: Shot;
  onTrim: (edge: "start" | "end") => void;
}) {
  const { ai, clips, project, update, updateShot, setStep, setFocusShot } = useStudio();
  const clip = shot.clipId ? clips.get(shot.clipId) : undefined;
  const at = project.shots.findIndex((s) => s.id === shot.id);
  const filmed = (s: Shot) => (s.clipId && clips.has(s.clipId)) || s.card || hasScene(s);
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
  const seen = clip ?? (shot.role === "asset" && shot.picture ? clips.get(shot.picture) : undefined);
  const landscape = seen && seen.width / seen.height > 9 / 16 + 0.02;
  const tall = seen && seen.width / seen.height < 9 / 16 - 0.02;

  if (tool === "words")
    return clip && !(shot.voiceOver && shot.voice) ? (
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
      <p className="py-4 text-center text-soft">{hasScene(shot) ? "This lasts as long as the voice." : "Text cards time themselves."}</p>
    );
  return (
    <div className="grid gap-4">
      {seen && (landscape || tall) && (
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
      {clip && shot.voice && (
        <Toggle
          label="Hear the voice-over"
          checked={!!shot.voiceOver}
          onChange={(voiceOver) => updateShot(shot.id, { voiceOver })}
        />
      )}
      <Tools
        label="This shot"
        tools={[
          (!!clip || hasScene(shot) || shot.card) && !!shot.line.trim() && {
            icon: "spark", label: ai ? (shot.visual ? "Change animation" : "Add animation") : shot.graphic ? "Change graphic" : "Add a graphic", act: onGraphic,
          },
          !!onRedraw && !shot.visual && { icon: "flip", label: shot.picture ? "Other picture" : "Add a picture", act: onRedraw },
          !clip && !!shot.picture && shot.role !== "asset" && {
            icon: "close", label: "Remove picture", act: () => updateShot(shot.id, { picture: null, pictureIdea: null, ...(shot.graphic ? {} : { graphic: plainWords(shot.line) }) }),
          },
          {
            icon: "camera",
            label: clip ? "Film it again" : "Film it instead",
            act: () => {
              setFocusShot(shot.id);
              setStep("shoot");
            },
          },
          others[0]?.id !== shot.id && { icon: "back", label: "Move earlier", act: () => swap(-1) },
          others.at(-1)?.id !== shot.id && { icon: "arrow", label: "Move later", act: () => swap(1) },
        ]}
      />
    </div>
  );
}

/** The same layout for every shot they filmed. One shot alone is changed in its own sheet. */
function LayoutSheet({ close }: { close: () => void }) {
  const { project, update } = useStudio();
  const setup = project.setup ?? DEFAULT_SETUP;
  return (
    <Dialog open title="Layout" onClose={close}>
      <p className="-mt-2 mb-4 text-soft">For every shot you’re in. Animations that no longer fit are made again.</p>
      <div role="group" aria-label="Layout" className="grid grid-cols-2 gap-2">
        {(["top", "bottom", "light", "none"] as const).map((r) => (
          <Tile
            key={r}
            on={setup.recipe === r}
            name={RECIPE_NAMES[r].name}
            what={RECIPE_NAMES[r].what}
            onClick={() => {
              update((p) => ({ shots: relayout(p.shots, setup.recipe, r), setup: { ...(p.setup ?? DEFAULT_SETUP), recipe: r } }));
              close();
            }}
          >
            <span className="grid h-20 place-items-center">
              <LayoutIcon layout={RECIPE_NAMES[r].icon} light={r === "light"} />
            </span>
          </Tile>
        ))}
      </div>
    </Dialog>
  );
}

function LookPanel({ onListen, onMusic, busy }: { onListen: () => void; onMusic: () => void; busy: boolean }) {
  const { project, ai, clips, update } = useStudio();
  const { style } = project;
  const [mine] = useState(() => !!myVoice());
  const [placing, setPlacing] = useState(false);
  const set = (patch: Partial<typeof style>) => update((p) => ({ style: { ...p.style, ...patch } }));
  return (
    <div className="grid gap-4">
      <div className="-my-2">
        <Row
          icon="play"
          label="Music"
          detail={musicName(project.music, project.music?.clipId ? clips.get(project.music.clipId)?.name : undefined)}
          onClick={onMusic}
        />
        {ai && project.shots.some((s) => s.clipId && s.role === "camera") && (
          <Row icon="film" label="Layout" detail={RECIPE_NAMES[project.setup?.recipe ?? "mix"].name} onClick={() => setPlacing(true)} />
        )}
        {placing && <LayoutSheet close={() => setPlacing(false)} />}
      </div>
      {ai && project.shots.some((s) => s.voice && s.voice.by !== "me") && (
        <Segmented<MadeVoice>
          label="Voice"
          value={voiceOf(project)}
          options={[...(mine ? (["mine"] as const) : []), ...VOICES].map((value) => ({ value, label: VOICE_NAMES[value] }))}
          onChange={(voice) => update({ voice })}
        />
      )}
      <Toggle label="Show captions" checked={style.captionsOn} onChange={(captionsOn) => set({ captionsOn })} />
      {style.captionsOn && (
        <Segmented<CaptionLook>
          label="Caption style"
          value={style.look}
          options={[
            { value: "marker", label: "Marker" },
            { value: "mixed", label: "Paper" },
            { value: "block", label: "Block" },
            { value: "plain", label: "Plain" },
          ]}
          onChange={(look) => set({ look })}
        />
      )}
      <Segmented<Lettering>
        label="Lettering"
        value={style.lettering ?? "condensed"}
        options={[
          { value: "condensed", label: "Loud" },
          { value: "round", label: "Friendly" },
          { value: "serif", label: "Classic" },
        ]}
        onChange={(lettering) => set({ lettering })}
      />
      <fieldset className="flex items-center justify-between">
        <legend className="sr-only">Colour</legend>
        <span aria-hidden="true">Colour</span>
        <div className="-mr-1.5 flex">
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
                className="size-7 rounded-full border border-soft/50 peer-checked:ring-2 peer-checked:ring-ink peer-checked:ring-offset-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#1861bb]"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <details className="group">
        <summary className="flex min-h-11 list-none items-center justify-between rounded-xl [&::-webkit-details-marker]:hidden">
          Fine-tune
          <Icon name="down" className="text-soft transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 pt-3">
          {style.captionsOn && (
            <>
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
              <label className="flex items-center justify-between gap-4">
                Spoken language
                <select
                  value={project.language}
                  onChange={(e) => update({ language: e.target.value })}
                  className="min-h-11 rounded-full bg-mist px-4 text-base"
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
            </>
          )}
          <Toggle label="Zoom in on every other shot" checked={style.punchIn} onChange={(punchIn) => set({ punchIn })} />
        </div>
      </details>
    </div>
  );
}

export function CutStep() {
  const { project, clips, timeline, ai, importing, setStep, setFocusShot, update } = useStudio();
  const maker = useMaker();
  const workshop = useWorkshop();
  const [sheet, setSheet] = useState<"graphic" | "music" | "review" | null>(null);
  const [making, setMaking] = useState("");
  const [makeError, setMakeError] = useState("");
  const errorText = useErrorText();
  const { cheer, advance } = useRewards();
  const [tool, setTool] = useState<Panel | "style">("shot");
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
        !s.voiceOver &&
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

  /** Something the app makes while the person stays here. */
  const work = async (label: string, job: () => Promise<boolean>) => {
    setMaking(label);
    setMakeError("");
    try {
      await job();
    } catch (e) {
      setMakeError(errorText(e));
    } finally {
      setMaking("");
    }
  };
  const mute = project.shots.filter((s) => needsVoice(s, voiceOf(project)));
  /** Lines that are the person's to say: planned that way, or said by them before. */
  const unsaid = mute.filter((s) => (s.role && !s.voice && (!project.faceless || project.setup?.reader === "me")) || s.voice?.by === "me");
  const blank = project.shots.filter((s) => !s.role && !s.clipId && !s.picture && s.pictureIdea);
  const unedited = segments.length > 0 && segments.every((s) => !s.shot.planned && !hasScene(s.shot)) && project.shots.some((s) => s.line.trim());
  const offer = unsaid.length
    ? {
        text: unsaid.some((s) => s.voice) ? "You changed a line you said." : unsaid.length === 1 ? "One shot has no voice." : `${unsaid.length} shots have no voice.`,
        label: "Say it",
        run: () => {
          setFocusShot(unsaid[0].id);
          setStep("shoot");
        },
      }
    : !ai
    ? null
    : mute.length
      ? {
          text: mute.some((s) => s.voice) ? "The voice is out of date." : "Some scenes have no voice yet.",
          label: "Update voice",
          run: () => work("Recording the voice…", maker.refresh),
        }
      : blank.length
        ? { text: "Some pictures are missing.", label: "Add them", run: () => work("Making pictures…", maker.refresh) }
        : unedited
          ? { text: "Add animation, layouts and music.", label: "Edit it for me", run: () => work("Editing your reel…", maker.plan) }
          : workshop.failed.size
            ? { text: workshop.failed.size === 1 ? "One animation didn’t work out." : `${workshop.failed.size} animations didn’t work out.`, label: "Try again", run: async () => workshop.retry() }
            : workshop.left || segments.length < 2
              ? null
              : { text: "Want an editor’s eye on it?", label: "Review it", run: async () => setSheet("review") };

  if (!selected) {
    return (
      <div className="page">
        <StepHead title="Cut it">There’s nothing to cut yet.</StepHead>
        <ActionBar>
          <Button variant="primary" size="lg" onClick={() => setStep("shoot")}>
            Film something
          </Button>
        </ActionBar>
      </div>
    );
  }
  return (
    <div className="page md:grid md:max-w-4xl md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-12 min-[1360px]:max-[1500px]:grid-cols-[260px_minmax(0,1fr)] min-[1360px]:max-[1500px]:gap-8">
      <div className="mb-4 max-md:order-2 md:sticky md:top-8">
        <Monitor playback={playback} />
      </div>
      <div className="flex min-w-0 grow flex-col max-md:contents">
        <div className="max-md:order-1 max-md:-mb-2">
          <StepHead title="Cut it" aside={watched ? "Every shot checked" : `${checked} of ${segments.length} checked`} />
        </div>
        <section aria-label={`Shot ${selected.index + 1}`} className="flex min-w-0 grow flex-col max-md:order-3">
          <Filmstrip
            playback={playback}
            selected={selected.shot.id}
            // A scene starts empty and fills up, so stop where there is something to see.
            onSelect={(s) => playback.player?.seek(s.startFrame + (s.kind === "scene" ? Math.min(24, Math.floor(s.frames / 3)) : 0))}
          />
          {making ? (
            <div role="status" className="mt-2 flex min-h-11 items-center gap-3 text-sm text-soft">
              <span className="spinner" />
              <span className="flex-1">{making}</span>
              <Button variant="quiet" className="-mr-5 text-sm" onClick={maker.stop}>
                Stop
              </Button>
            </div>
          ) : (
            (offer || workshop.left > 0) && (
              <div className="mt-2 flex items-center justify-between gap-2 text-sm text-soft">
                {workshop.left > 0 && !unsaid.length && !mute.length ? (
                  <span role="status" className="flex min-h-11 items-center gap-3">
                    <span className="spinner" />
                    {workshop.left === 1 ? "Animating the last shot" : `Animating, ${workshop.left} shots left`}
                  </span>
                ) : (
                  offer?.text
                )}
                {offer && <Button className="text-sm" disabled={importing} onClick={() => void offer.run()}>
                  <Icon name={unsaid.length ? "mic" : "spark"} />
                  {offer.label}
                </Button>}
              </div>
            )
          )}
          {makeError && <Notice tone="error">{makeError}</Notice>}
          {left > 0 && (
            <p className="mt-2 text-sm text-soft">
              {left === 1 ? "1 empty shot is" : `${left} empty shots are`} left out.
            </p>
          )}
          <div className="mt-4 mb-4">
            <Segmented<Panel | "style">
              label="Tools"
              value={tool}
              options={[
                { value: "shot", label: "Shot" },
                { value: "words", label: "Words" },
                { value: "trim", label: "Trim" },
                { value: "style", label: "Style" },
              ]}
              onChange={setTool}
            />
          </div>
          {tool === "style" ? (
            <LookPanel busy={status.state === "working"} onListen={listenAgain} onMusic={() => setSheet("music")} />
          ) : (
            <ShotPanel
              key={selected.shot.id}
              tool={tool}
              shot={selected.shot}
              onMove={() => (pending.current = { id: selected.shot.id, edge: "start" })}
              onGraphic={() => setSheet("graphic")}
              onRedraw={
                ai && !making && !selected.shot.clipId && selected.shot.pictureIdea
                  ? () => void work("Making a picture…", () => maker.redraw(selected.shot))
                  : null
              }
              onTrim={(edge) => (pending.current = { id: selected.shot.id, edge })}
            />
          )}
          {timeline.seconds > MAX_REEL_SECONDS && (
            <Notice tone="error">
              This is {timecode(timeline.seconds)} long. Reels can be up to 3 minutes, so trim something.
            </Notice>
          )}
          {status.state === "working" && (
            <div role="status" className="mt-1 flex items-center justify-between gap-2 text-sm text-soft">
              {status.progress.phase === "download"
                ? `Getting the caption engine, ${Math.round(status.progress.fraction * 100)}%`
                : `Matching captions to your voice, ${status.done + 1} of ${status.total}`}
              <Button variant="quiet" className="-mr-5 text-sm" onClick={cancel}>
                Cancel
              </Button>
            </div>
          )}
          {status.state === "failed" && (tool === "words" || tool === "shot") && (
            <div role="alert" className="mt-1 flex items-center justify-between gap-2 text-sm text-soft">
              {wordless
                ? "We couldn’t listen to your video. Try again, or type the captions."
                : "Captions are timed by estimate. Matching your voice didn’t work."}
              <Button variant="quiet" className="-mr-5 text-sm" onClick={listen}>
                Try again
              </Button>
            </div>
          )}
          {status.state === "idle" && rough && (tool === "words" || tool === "shot") && (
            <Button variant="quiet" className="mt-1 -ml-5 self-start text-sm" onClick={listen}>
              Match to my voice (80 MB, once)
            </Button>
          )}
          <ActionBar>
            <DirectChat step="cut" shotId={selected.shot.id} disabled={!!making} />
            <Button variant="primary" size="lg" disabled={!!making} onClick={() => advance("finish")}>
              Finish it
            </Button>
          </ActionBar>
        </section>
      </div>
      {sheet === "graphic" &&
        (ai ? <AnimationSheet segment={selected} close={() => setSheet(null)} /> : <GraphicSheet segment={selected} close={() => setSheet(null)} />)}
      {sheet === "music" && <MusicSheet close={() => setSheet(null)} />}
      {sheet === "review" && (
        <ReviewSheet
          close={() => setSheet(null)}
          onRetake={(id) => {
            setFocusShot(id);
            setStep("shoot");
          }}
        />
      )}
    </div>
  );
}
