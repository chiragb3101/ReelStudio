"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { askAi, myVoice } from "@/core/ai";
import { voiceOf } from "@/core/project";
import { DEFAULT_SETUP } from "@/core/setup";
import { MOTIONS, RECIPES, VOICES, type Bed, type Layout, type MadeVoice, type Motion, type Recipe, type Setup } from "@/core/types";
import { readAloud } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { LayoutIcon } from "./animation-sheet";
import { ActionBar, Button, Icon, IconButton, Notice, Row, Segmented, StepHead, useBackGuard, useErrorText } from "./kit";
import { heroSample, Sample, STYLE_SAMPLES } from "./samples";
import { CopyVoice, VOICE_NAMES } from "./voice";

export const RECIPE_NAMES: Record<Recipe, { name: string; what: string; icon: Layout | "scene" }> = {
  mix: { name: "Mix it", what: "Each line gets what suits it", icon: "behind" },
  top: { name: "Me on top", what: "Animation below", icon: "below" },
  bottom: { name: "Me below", what: "Animation on top", icon: "above" },
  light: { name: "Mostly me", what: "Small highlights come and go", icon: "over" },
  none: { name: "Only me", what: "No animation", icon: "full" },
  motion: { name: "No me", what: "All animation", icon: "scene" },
};

const MOTION_NAMES: Record<Motion, { name: string; what: string }> = {
  auto: { name: "Pick for me", what: "The style that suits your script" },
  news: { name: "News", what: "Real photos and headlines that turn up as you name them" },
  essay: { name: "Photo story", what: "Full-screen photographs and one large sentence" },
  collage: { name: "Collage", what: "Real photos, torn paper and a red marker" },
  docu: { name: "Archive", what: "Dark, like a documentary, with old photos and cuttings" },
  poster: { name: "Poster", what: "Flat colour and one huge thing at a time" },
  type: { name: "Big type", what: "The words are the picture" },
  screens: { name: "Screens", what: "Apps and interfaces, seen from close by" },
  paper: { name: "Paper", what: "Cut-outs in layers, like a pop-up book" },
  sketch: { name: "Sketch", what: "Explained with a marker" },
  story: { name: "Character", what: "Someone lives the story" },
};

type Screen = "layout" | "motion" | "hero" | "sound";

/** One of several pictures to pick from. */
export function Tile({ on, name, what, onClick, children }: { on: boolean; name: string; what?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="relative flex min-w-0 flex-col gap-2 rounded-3xl bg-mist p-3 text-left ring-inset aria-pressed:ring-3 aria-pressed:ring-ink"
    >
      {children}
      <span className="px-1 pb-1">
        <span className="block leading-5 font-semibold wrap-anywhere">{name}</span>
        {what && <span className="mt-0.5 block text-sm leading-5 text-soft">{what}</span>}
      </span>
      {on && (
        <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-ink text-white">
          <Icon name="check" size={16} />
        </span>
      )}
    </button>
  );
}

/** Someone the animations can follow. Three to choose from, or nobody. */
function Heroes({ setup, choose }: { setup: Setup; choose: (patch: Partial<Setup>) => void }) {
  const { project } = useStudio();
  const [round, setRound] = useState(0);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const [asked] = useState(() => ({
    task: "heroes" as const,
    idea: project.idea.trim().slice(0, 4000),
    tone: project.tone,
    lang: project.language,
    script: project.shots.map((s) => s.line.trim().slice(0, 600)).filter(Boolean).slice(0, 20),
  }));
  const latest = useRef(choose);
  useEffect(() => {
    latest.current = choose;
  });
  const have = !!setup.heroes?.length;
  useEffect(() => {
    // Asked for once, and again only when they want others.
    if (have && !round) return;
    const control = new AbortController();
    askAi(asked, control.signal).then(
      ({ heroes }) => {
        if (control.signal.aborted) return;
        latest.current({ heroes, hero: heroes[0] ?? null });
        setRound(0);
      },
      (e: unknown) => {
        if (!control.signal.aborted) setError(errorText(e));
      },
    );
    return () => control.abort();
  }, [asked, have, round, errorText]);
  const waiting = (!have || round > 0) && !error;
  return (
    <>
      {waiting ? (
        <p role="status" className="flex min-h-48 items-center justify-center gap-3 rounded-3xl bg-mist">
          <span className="spinner" />
          Sketching three characters…
        </p>
      ) : (
        <div role="group" aria-label="Characters" className="grid grid-cols-3 gap-2">
          {setup.heroes?.map((h) => (
            <Tile key={h.name} on={setup.hero?.name === h.name} name={h.name} onClick={() => choose({ hero: h })}>
              <Sample code={heroSample(h)} tall={false} className="rounded-2xl" />
            </Tile>
          ))}
        </div>
      )}
      {setup.hero && !waiting && (
        <p aria-live="polite" className="mt-3 text-soft">
          {setup.hero.note}
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="mt-3">
        <Row icon={setup.hero ? "close" : "check"} label="No character" aria-pressed={!setup.hero} onClick={() => choose({ hero: null })} />
        <Row
          icon="flip"
          label={error ? "Try again" : "Show me three more"}
          disabled={waiting}
          onClick={() => {
            setError("");
            setRound((n) => n + 1);
          }}
        />
      </div>
    </>
  );
}

/** Whose voice reads the reel, heard on its own first line. */
function Voices({ setup, choose }: { setup: Setup; choose: (patch: Partial<Setup>) => void }) {
  const { project, update, ai, copiesVoices } = useStudio();
  const [mine, setMine] = useState(() => !!myVoice());
  const [copying, setCopying] = useState(false);
  const [loading, setLoading] = useState<MadeVoice>();
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const player = useRef<HTMLAudioElement | null>(null);
  const request = useRef<AbortController | null>(null);
  /** What was heard already is not made, and paid for, again. */
  const heard = useRef(new Map<MadeVoice, string>());
  useEffect(
    () => () => {
      request.current?.abort();
      player.current?.pause();
    },
    [],
  );
  const line = project.shots.find((s) => s.line.trim())?.line.trim().slice(0, 600) ?? "";
  const voice = voiceOf(project);
  async function hear(by: MadeVoice) {
    update({ voice: by });
    choose({ reader: "app" });
    setError("");
    request.current?.abort();
    player.current?.pause();
    const control = new AbortController();
    request.current = control;
    // Made right in the tap, or a phone would refuse to play it later.
    const audio = new Audio();
    player.current = audio;
    try {
      let source = heard.current.get(by);
      if (!source) {
        setLoading(by);
        const said = await readAloud(line, by, project.language, control.signal);
        source = `data:${said.type};base64,${said.audio}`;
        heard.current.set(by, source);
      }
      if (control.signal.aborted) return;
      audio.src = source;
      await audio.play().catch(() => undefined);
    } catch (e) {
      if (!control.signal.aborted) setError(errorText(e));
    } finally {
      if (request.current === control) setLoading(undefined);
    }
  }
  const pick = (by: MadeVoice, label: string) => (
    <Row
      key={by}
      icon={setup.reader === "app" && voice === by ? "check" : "play"}
      label={loading === by ? `${label}, one moment…` : label}
      aria-pressed={setup.reader === "app" && voice === by}
      onClick={() => void hear(by)}
    />
  );
  return (
    <section aria-label="Voice" className="mb-6">
      <h2 className="text-sm text-soft">Voice. Tap one to hear your first line.</h2>
      {ai && VOICES.map((v) => pick(v, VOICE_NAMES[v]))}
      {copiesVoices && (mine ? pick("mine", "A copy of my voice") : <Row icon="mic" label="Copy my voice" onClick={() => setCopying(true)} />)}
      <Row
        icon={setup.reader === "me" ? "check" : "mic"}
        label="I’ll read it myself"
        aria-pressed={setup.reader === "me"}
        onClick={() => {
          request.current?.abort();
          player.current?.pause();
          choose({ reader: "me" });
        }}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {copying && (
        <CopyVoice
          close={() => setCopying(false)}
          onDone={() => {
            setMine(true);
            setCopying(false);
            update({ voice: "mine" });
            choose({ reader: "app" });
          }}
        />
      )}
    </section>
  );
}

/** How the reel looks and sounds, picked once its script is final and before anything is planned or made. */
export function SetupFlow({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { project, update } = useStudio();
  const setup = project.setup ?? DEFAULT_SETUP;
  const faceless = !!project.faceless;
  const [asksLayout] = useState(!faceless);
  const screens: Screen[] = [
    ...(asksLayout ? (["layout"] as const) : []),
    ...(setup.recipe === "none" && !faceless ? [] : (["motion"] as const)),
    ...(setup.motion === "story" ? (["hero"] as const) : []),
    "sound",
  ];
  const [at, setAt] = useState(0);
  const screen = screens[Math.min(at, screens.length - 1)];
  const last = at >= screens.length - 1;
  const choose = (patch: Partial<Setup>) => update((p) => ({ setup: { ...(p.setup ?? DEFAULT_SETUP), ...patch } }));
  const back = () => (at > 0 ? setAt(at - 1) : onBack());
  useBackGuard(back);
  function finish() {
    // A character that was picked for another style does not come along.
    choose({ done: true, ...(setup.motion === "story" ? {} : { hero: null }) });
    onDone();
  }
  const recipe: Recipe = faceless ? "motion" : setup.recipe;
  return (
    <div className="page">
      <div className="-mt-2 mb-4 -ml-3 flex items-center gap-1 text-sm text-soft">
        <IconButton label="Back" onClick={back}>
          <Icon name="back" />
        </IconButton>
        <span role="status" className="tabular-nums">
          {at + 1} of {screens.length}
        </span>
      </div>
      <div key={screen} className="animate-rise">
        {screen === "layout" && (
          <>
            <StepHead title="Where are you in it?" />
            <div role="group" aria-label="Layout" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {RECIPES.map((r) => (
                <Tile
                  key={r}
                  on={recipe === r}
                  name={RECIPE_NAMES[r].name}
                  what={RECIPE_NAMES[r].what}
                  onClick={() => {
                    update({ faceless: r === "motion" });
                    choose({ recipe: r });
                  }}
                >
                  <span className="grid h-20 place-items-center">
                    <LayoutIcon layout={RECIPE_NAMES[r].icon} light={r === "light"} />
                  </span>
                </Tile>
              ))}
            </div>
          </>
        )}
        {screen === "motion" && (
          <>
            <StepHead title="How should it move?" />
            <div role="group" aria-label="Animation style" className="grid grid-cols-3 gap-2">
              {MOTIONS.map((m) => (
                <Tile key={m} on={setup.motion === m} name={MOTION_NAMES[m].name} onClick={() => choose({ motion: m })}>
                  {m === "auto" ? (
                    <span className="grid aspect-[4/5] w-full place-items-center rounded-2xl bg-butter">
                      <Icon name="spark" size={34} />
                    </span>
                  ) : (
                    <Sample code={STYLE_SAMPLES[m]} className="aspect-[4/5] rounded-2xl object-cover" />
                  )}
                </Tile>
              ))}
            </div>
            <p aria-live="polite" className="mt-3 text-soft">
              {MOTION_NAMES[setup.motion].what}
            </p>
          </>
        )}
        {screen === "hero" && (
          <>
            <StepHead title="Who is the story about?" />
            <Heroes setup={setup} choose={choose} />
          </>
        )}
        {screen === "sound" && (
          <>
            <StepHead title="How should it sound?" />
            {faceless && <Voices setup={setup} choose={choose} />}
            <h2 className="mb-2 text-sm text-soft">Music under the voice</h2>
            <Segmented<Bed>
              label="Music"
              value={setup.bed}
              options={[
                { value: "soft", label: "Soft" },
                { value: "full", label: "Fuller" },
                { value: "none", label: "None" },
              ]}
              onChange={(bed) => choose({ bed })}
            />
          </>
        )}
      </div>
      <ActionBar>
        {at === 0 && !last && (
          <Button size="lg" onClick={finish}>
            Choose for me
          </Button>
        )}
        <Button variant="primary" size="lg" onClick={() => (last ? finish() : setAt(at + 1))}>
          {last ? "Plan my reel" : "Next"}
        </Button>
      </ActionBar>
    </div>
  );
}
