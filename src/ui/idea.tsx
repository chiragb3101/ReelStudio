"use client";

import { useRef, useState } from "react";
import { SPOKEN, TONES, type Asset, type Brief, type Question, type Spoken, type Tone } from "@/core/types";
import { AGENT_PROMPT } from "@/core/launch";
import type { Making } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { ActionBar, Button, Dialog, Icon, IconButton, Notice, PasteHint, Poster, Row, Segmented, StepHead, Tools, useBackGuard, useErrorText, usePastedFiles } from "./kit";

const TONE_NAMES: Record<Tone, string> = {
  direct: "Straight to it",
  story: "Tell a story",
  teach: "Teach me",
  provoke: "Challenge me",
  chatty: "Like a friend",
  rally: "Get us moving",
};

export const SPOKEN_NAMES: Record<Spoken, string> = { en: "English", hinglish: "Hinglish", hi: "हिन्दी" };

export const mediaAccept = "image/*,video/*,.mov,.mp4,.webm,.m4v";

/** Where a reel starts: one idea, in the person's own words. */
export function Idea({
  error,
  onNext,
  onWrite,
  onVideo,
  onAnswers,
  onLanguage,
  begun,
}: {
  error: string;
  /** Back to what they were asked, when there is anything. */
  onAnswers: (() => void) | null;
  onLanguage: (language: string) => void;
  /** There is a script already, so this is a look back. */
  begun: boolean;
  onNext: () => void;
  onWrite: () => void;
  onVideo: () => void;
}) {
  const { project, update } = useStudio();
  const { idea, tone, language, faceless, launch } = project;
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Shown to copy by hand where the browser will not. */
  const [prompting, setPrompting] = useState(false);
  return (
    <div className="page">
      {launch ? (
        <>
          <StepHead title="What are you launching?">The agent that built it knows it best. Give it this prompt, and paste its answer here.</StepHead>
          <Button
            size="lg"
            className="mb-4 w-full"
            onClick={() =>
              void navigator.clipboard.writeText(AGENT_PROMPT).then(
                () => setCopied(true),
                () => setPrompting(true),
              )
            }
          >
            <Icon name={copied ? "check" : "copy"} />
            <span aria-live="polite">{copied ? "Copied. Paste it to your agent" : "Copy the prompt for your agent"}</span>
          </Button>
          {prompting && (
            <Dialog open title="The prompt" onClose={() => setPrompting(false)}>
              <textarea readOnly rows={12} aria-label="The prompt" value={AGENT_PROMPT} onFocus={(e) => e.target.select()} className="field resize-none text-sm" />
            </Dialog>
          )}
        </>
      ) : (
        <StepHead title="What’s your reel about?" />
      )}
      <textarea
        aria-label="Your idea"
        rows={4}
        maxLength={4000}
        value={idea}
        placeholder={launch ? "Paste the brief, or tell it yourself" : "I built an app that plans my week"}
        onChange={(e) => update({ idea: e.target.value })}
        className="field min-h-40 resize-none rounded-3xl! p-6! text-xl! leading-8"
      />
      <div className="mt-4 grid gap-2">
        <Segmented
          label="Language of the video"
          value={language}
          options={SPOKEN.map((value: string) => ({ value, label: SPOKEN_NAMES[value as Spoken] }))}
          onChange={onLanguage}
        />
        <Segmented
          label="Who is in it"
          value={faceless ? "voice" : "me"}
          options={[
            { value: "me", label: "I’m in it" },
            { value: "voice", label: "No camera" },
          ]}
          onChange={(who) => update({ faceless: who === "voice" })}
        />
      </div>
      <div className="mt-2">
        <Row icon="mic" label={TONE_NAMES[tone]} detail="How it sounds" onClick={() => setPicking(true)} />
        {onAnswers && <Row icon="chat" label="Your answers" detail="What you told me about it" onClick={onAnswers} />}
      </div>
      <Dialog open={picking} title="How should it sound?" onClose={() => setPicking(false)}>
        {TONES.map((t) => (
          <Row
            key={t}
            icon={t === tone ? "check" : "mic"}
            label={TONE_NAMES[t]}
            aria-pressed={t === tone}
            onClick={() => {
              update({ tone: t });
              setPicking(false);
            }}
          />
        ))}
      </Dialog>
      {error && <Notice tone="error">{error}</Notice>}
      {!begun && (
        <Tools
          label="Other ways to start"
          className="mt-3"
          tools={[
            !launch && { icon: "text", label: "Write it myself", act: onWrite },
            !launch && { icon: "upload", label: "I have a video", act: onVideo },
            { icon: launch ? "back" : "share", label: launch ? "Something else" : "Announce an app", act: () => update({ launch: !launch }) },
          ]}
        />
      )}
      <ActionBar>
        <Button variant="primary" size="lg" disabled={idea.trim().length < 3} onClick={onNext}>
          Next
        </Button>
      </ActionBar>
    </div>
  );
}

function Ask({ question, onAnswer }: { question: Question; onAnswer: (answer: string) => void }) {
  const { options, answer } = question;
  return (
    <>
      <div role="group" aria-label="Answers" className="grid gap-2">
        {options.map((o) => (
          <button
            type="button"
            key={o}
            aria-pressed={o === answer}
            className="min-h-14 rounded-2xl bg-mist px-5 py-3 text-left font-semibold aria-pressed:bg-ink aria-pressed:text-white"
            onClick={() => onAnswer(o === answer ? "" : o)}
          >
            {o}
          </button>
        ))}
      </div>
      <textarea
        aria-label="In your own words"
        rows={2}
        maxLength={1000}
        placeholder="Or say it in your own words"
        value={options.includes(answer) ? "" : answer}
        onChange={(e) => onAnswer(e.target.value)}
        className="field mt-3 resize-none"
      />
    </>
  );
}

/** One thing of the person's own: add it, look at it, change it. */
export function AssetPicker({ asset, primary = false }: { asset: Asset; primary?: boolean }) {
  const { clips, attachAsset, removeAsset, importing } = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const clip = asset.clipId ? clips.get(asset.clipId) : undefined;
  async function add(file: File) {
    setError("");
    try {
      await attachAsset(asset.id, file, file.name);
    } catch (e) {
      setError(errorText(e));
    }
  }
  const free = !clip && !importing;
  usePastedFiles(([file]) => void add(file), free);
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        accept={mediaAccept}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void add(file);
          e.target.value = "";
        }}
      />
      {clip ? (
        <div className="flex items-center gap-4 rounded-3xl bg-mist p-4">
          <span className="block h-36 w-24 shrink-0 animate-pop overflow-hidden rounded-2xl">
            <Poster clip={clip} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Added</span>
            <span className="block truncate text-sm text-soft">{clip.name}</span>
          </span>
          <IconButton label="Remove it" onClick={() => removeAsset(asset.id)}>
            <Icon name="trash" />
          </IconButton>
        </div>
      ) : (
        <button
          type="button"
          disabled={importing}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file && free) void add(file);
          }}
          className={`grid min-h-56 w-full place-content-center justify-items-center gap-3 rounded-3xl p-6 font-semibold ${primary ? "bg-butter" : "bg-mist"}`}
        >
          {importing ? <span className="spinner" /> : <Icon name="upload" size={26} />}
          {importing ? "Adding…" : "Add a picture or recording"}
          {!importing && <PasteHint lead="or paste" />}
        </button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </>
  );
}

/** What only the person knows, one thing at a time. */
export function Questions({ brief, error, onDone, onBack }: { brief: Brief; error: string; onDone: () => void; onBack: () => void }) {
  const { update, importing } = useStudio();
  const steps = [...brief.questions, ...brief.assets];
  const at = Math.min(brief.at, steps.length - 1);
  const question = brief.questions[at];
  const asset = question ? undefined : brief.assets[at - brief.questions.length];
  const last = at === steps.length - 1;
  const change = (patch: Partial<Brief>) => update((p) => ({ brief: { ...(p.brief ?? brief), ...patch } }));
  const back = () => (at > 0 ? change({ at: at - 1 }) : onBack());
  useBackGuard(back);
  const given = question ? !!question.answer.trim() : !!asset?.clipId;
  return (
    <div className="page">
      <div className="-mt-2 mb-4 -ml-3 flex items-center gap-1 text-sm text-soft">
        <IconButton label="Back" onClick={back}>
          <Icon name="back" />
        </IconButton>
        <span role="status" className="tabular-nums">
          {at + 1} of {steps.length}
        </span>
      </div>
      <div key={at} className="animate-rise">
        <StepHead title={question?.text ?? asset?.name ?? "Ready to write"}>{asset?.why}</StepHead>
        {question && (
          <Ask
            question={question}
            onAnswer={(answer) =>
              change({ questions: brief.questions.map((q, i) => (i === at ? { ...q, answer } : q)) })
            }
          />
        )}
        {asset && <AssetPicker asset={asset} primary />}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <ActionBar>
        <Button
          variant={given || last ? "primary" : "secondary"}
          size="lg"
          disabled={importing}
          onClick={() => (last ? onDone() : change({ at: at + 1 }))}
        >
          {last ? "Make the outline" : given ? "Next" : asset ? "Not now" : "Skip"}
        </Button>
      </ActionBar>
    </div>
  );
}

const WORKING = {
  asking: "Getting your questions ready",
  outline: "Working out the story",
  hooks: "Trying ways to begin",
  writing: "Writing your script",
  planning: "Directing your reel",
  making: "Filling your shots",
};

export function Working({ making, stop }: { making: Making; stop: () => void }) {
  const title = WORKING[making.stage];
  const fraction = making.stage === "making" && making.total ? making.done / making.total : null;
  return (
    <div className="page">
      <StepHead title={title} aside={making.stage === "making" ? `${making.done} of ${making.total}` : undefined}>
        {making.stage === "outline" && "Five beats, before any words."}
        {making.stage === "hooks" && "Each with the picture that goes with it."}
        {making.stage === "writing" && "Looking up facts too, if it needs any."}
        {making.stage === "planning" && "Angles, layouts, animation and music."}
      </StepHead>
      <div
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
        className="mb-6 h-1 overflow-hidden rounded-full bg-rule"
      >
        <span
          className={`block h-full rounded-full bg-ink transition-[width] duration-500 ${fraction === null ? "w-1/4 animate-pulse" : ""}`}
          style={fraction === null ? undefined : { width: `${Math.max(4, fraction * 100)}%` }}
        />
      </div>
      <div aria-hidden="true" className="grid gap-3">
        {[90, 70, 80, 55, 75].map((w, i) => (
          <span key={i} className="block h-6 animate-pulse rounded-full bg-mist" style={{ width: `${w}%`, animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
      <ActionBar>
        <Button size="lg" onClick={stop}>
          Stop
        </Button>
      </ActionBar>
    </div>
  );
}
