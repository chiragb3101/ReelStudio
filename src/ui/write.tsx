"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { askAi } from "@/core/ai";
import type { AiResult } from "@/core/ai-contract";
import { askFor, FORMATS, type Format } from "@/core/formats";
import { aboutOf, myProfile } from "@/core/profile";
import { countWords, figures, hooksFor, isApproved, newBrief, newShot, opens, reworded, speakingSeconds, splitIntoLines, writingAt } from "@/core/project";
import { MAX_REEL_SECONDS, SPOKEN, type Beat, type BeatPart, type Hook, type Outline, type Shot, type Source, type Spoken, type Writing } from "@/core/types";
import { useMaker } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { useUndo, type Undo } from "@/state/undo";
import { Chat, useRail } from "./chat";
import { Idea, Questions, SPOKEN_NAMES, Working } from "./idea";
import { ActionBar, Button, Dialog, Icon, Notice, Row, StepHead, Tools, useBackGuard, useErrorText } from "./kit";
import { useRewards } from "./rewards";
import { SetupFlow } from "./setup";

const prompts = [
  "What would make someone stop scrolling?",
  "What happened next?",
  "What should they remember?",
];
function Grow(props: ComponentProps<"textarea">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = () => {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

const TRAIL = [
  { view: "idea", name: "Idea" },
  { view: "outline", name: "Outline" },
  { view: "hook", name: "Hook" },
  { view: "script", name: "Script" },
] as const;

/** Where the script comes from, one tap away in both directions. */
function Trail({ at, open, go }: { at: Writing; open: (view: Writing) => boolean; go: (view: Writing) => void }) {
  const now = at === "questions" ? "idea" : at;
  return (
    <nav aria-label="Writing" className="mx-auto mb-5 w-full max-w-lg px-6">
      <ol className="flex rounded-full bg-mist p-1">
        {TRAIL.map(({ view, name }) => (
          <li key={view} className="flex-1">
            <button
              type="button"
              aria-current={view === now ? "page" : undefined}
              disabled={!open(view)}
              onClick={() => go(view)}
              className="min-h-11 w-full rounded-full px-1 text-sm aria-[current]:bg-white aria-[current]:font-semibold aria-[current]:shadow-[0_1px_4px_#17150f1f]"
            >
              {name}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** An idea, an outline of it, a hook to pick, then a script that is worked on until the person approves it. */
export function WriteStep() {
  const { project, ai, update, peek } = useStudio();
  const { advance } = useRewards();
  const maker = useMaker();
  const undo = useUndo();
  const [choosing, setChoosing] = useState(false);
  /** Something on this screen is being changed, so it stays in sight. */
  const [revising, setRevising] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const { brief, shots } = project;
  const view = ai ? writingAt(project) : "script";
  const written = shots.some((s) => s.line.trim());

  const show = (next: Writing) => {
    setError("");
    window.scrollTo(0, 0);
    update((p) => ({ brief: { ...(p.brief ?? newBrief()), view: next } }));
  };
  async function run(work: () => Promise<boolean>): Promise<boolean> {
    setError("");
    try {
      return await work();
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }
  /** Changes what is on screen. Throws what went wrong. */
  async function revise(ask: string): Promise<boolean> {
    setRevising(true);
    try {
      return await (view === "outline" ? maker.outline(ask) : view === "hook" ? maker.hooks(ask) : maker.script({ ask }));
    } finally {
      setRevising(false);
    }
  }
  async function next() {
    const same = brief?.about === project.idea.trim();
    if (same && brief?.outline) return show("outline");
    if (same && brief && brief.questions.length + brief.assets.length) {
      return update({ brief: { ...brief, at: 0, view: "questions" } });
    }
    // Nothing to ask is fine too: then it goes straight to the outline.
    if (!(await run(maker.question))) return;
    const asked = peek().brief;
    if (asked && !asked.questions.length && !asked.assets.length) await run(() => maker.outline());
  }
  function hook() {
    const { hooks } = peek().brief ?? {};
    if (hooks?.made === hooksFor(peek())) return show("hook");
    void run(() => maker.hooks());
  }
  /** Once there is a script, its lines move to the new language with it. */
  function speak(language: string) {
    if (language === project.language) return;
    if (!written) return update({ language });
    const name = language === "en" ? "English" : language === "hi" ? "Hindi" : "Hinglish";
    void run(() => undo.keep(() => maker.script({ ask: `Say the whole script in ${name}, the way people really speak it, not translated word for word. Keep the story and the order of the lines.`, language })));
  }
  async function approve() {
    update({ shots: peek().shots.filter((s) => s.line.trim() || s.clipId || s.direction) });
    // How it looks and sounds is asked once a reel, now that it is known what it says.
    if (!peek().setup?.done) return setChoosing(true);
    setChoosing(false);
    if (!(await run(maker.plan))) return;
    if (!peek().faceless || peek().setup?.reader === "me") return advance("shoot");
    // Nothing to film: the lines are read out, and it goes straight to the cut. A voice that failed is offered there again.
    await run(maker.fill);
    advance("cut");
  }

  const { making } = maker;
  if (making && !revising) return <Working making={making} stop={maker.stop} />;
  if (choosing) return <SetupFlow onDone={() => void approve()} onBack={() => setChoosing(false)} />;
  const talk = { onAsk: revise, onStop: maker.stop, undo };
  const open = (v: Writing) => !revising && (v === "idea" || (v === "outline" ? !!brief?.outline : v === "hook" ? !!brief?.outline || written : written || view === "script"));
  return (
    <>
      {ai && <Trail at={view} open={open} go={(v) => (v === "hook" ? hook() : show(v))} />}
      {view === "questions" && brief ? (
        <Questions brief={brief} error={error} onDone={() => void run(() => maker.outline())} onBack={() => show("idea")} />
      ) : view === "outline" && brief?.outline ? (
        <Beats {...talk} key="outline" outline={brief.outline} error={error} busy={revising} ask={(text) => void run(() => undo.keep(() => revise(text)))} onNext={hook} onSkip={() => void run(() => maker.script({ fresh: true }))} onBack={() => show("idea")} />
      ) : view === "hook" ? (
        <Hooks
          {...talk}
          error={error}
          busy={revising}
          onMore={() => void run(() => revise("Show me five others"))}
          onUse={(offer) => {
            void undo.keep(async () => {
              const first = peek().shots.find((s) => s.line.trim());
              if (first) update((p) => ({ shots: reworded(p.shots, first.id, offer.line).map((s) => (s.id === first.id ? { ...s, ...opens(offer) } : s)) }));
              show("script");
              return true;
            });
          }}
          onWrite={(offer) => void run(() => undo.keep(() => maker.script({ fresh: true, hook: offer })))}
          onBack={() => show(brief?.outline ? "outline" : "script")}
        />
      ) : view === "script" ? (
        <Lines
          {...talk}
          problem={error}
          revising={revising}
          ask={(text) => void run(() => undo.keep(() => revise(text)))}
          onHook={hook}
          onLanguage={speak}
          onApprove={() => void approve()}
          onFilm={() => {
            update({ shots: peek().shots.filter((s) => s.line.trim() || s.clipId || s.direction) });
            advance("shoot");
          }}
        />
      ) : (
        <Idea
          error={error}
          begun={written}
          onNext={() => void next()}
          onWrite={() => show("script")}
          onVideo={() => update({ shots: [newShot()], step: "shoot" })}
          onAnswers={brief && brief.about === project.idea.trim() && brief.questions.length + brief.assets.length ? () => update({ brief: { ...brief, at: 0, view: "questions" } }) : null}
          onLanguage={speak}
        />
      )}
    </>
  );
}

interface TalkProps {
  onAsk: (ask: string) => Promise<boolean>;
  onStop: () => void;
  undo: Undo;
}

/** A change is on its way that was not asked for in the chat. */
function Busy({ stop }: { stop: () => void }) {
  return (
    <p role="status" className="mb-3 flex items-center gap-3 rounded-2xl bg-mist px-4 py-1 text-sm">
      <span className="spinner" />
      <span className="flex-1">Working on it…</span>
      <button type="button" className="min-h-11 px-2 font-semibold" onClick={stop}>
        Stop
      </button>
    </p>
  );
}

const BEAT: Record<BeatPart, { name: string; what: string }> = {
  hook: { name: "Hook", what: "Why they stop" },
  trigger: { name: "Trigger", what: "What set it off" },
  outcome: { name: "Outcome", what: "What you did" },
  result: { name: "Result", what: "Why it matters to them" },
  action: { name: "Call to action", what: "What they do next" },
};

/** What happens, before any words: five beats to change, and what only the person can add. */
function Beats({
  outline,
  error,
  busy,
  ask,
  onNext,
  onSkip,
  onBack,
  ...talk
}: TalkProps & { outline: Outline; error: string; busy: boolean; ask: (text: string) => void; onNext: () => void; onSkip: () => void; onBack: () => void }) {
  const { update } = useStudio();
  const [telling, setTelling] = useState(false);
  useBackGuard(onBack);
  const change = (part: BeatPart, patch: Partial<Beat>) =>
    update((p) => (p.brief?.outline ? { brief: { ...p.brief, outline: { ...p.brief.outline, beats: p.brief.outline.beats.map((b) => (b.part === part ? { ...b, ...patch } : b)) } } } : {}));
  return (
    <div className="page">
      <StepHead title="Your outline" aside={FORMATS.find((f) => f.id === outline.format)?.name}>
        {outline.angle}
      </StepHead>
      {busy && <Busy stop={talk.onStop} />}
      <ol className="grid gap-3">
        {outline.beats.map((b) => (
          <li key={b.part} className="rounded-3xl border border-rule px-5 pt-4 pb-3">
            <h2 className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{BEAT[b.part].name}</span>
              <span className="text-sm text-soft">{BEAT[b.part].what}</span>
            </h2>
            <Grow
              aria-label={BEAT[b.part].name}
              readOnly={busy}
              maxLength={1200}
              value={b.what}
              onChange={(e) => change(b.part, { what: e.target.value })}
              className="mt-1 block w-full resize-none overflow-hidden bg-transparent py-1 leading-7 outline-none!"
            />
            {b.missing && (
              <label className="mt-2 mb-1 block rounded-2xl bg-butter p-4 text-sm">
                {b.missing}
                <Grow
                  aria-label={b.missing}
                  readOnly={busy}
                  maxLength={1000}
                  placeholder="Only you know this"
                  value={b.answer}
                  onChange={(e) => change(b.part, { answer: e.target.value })}
                  className="mt-2 block w-full resize-none overflow-hidden rounded-xl bg-white px-3 py-2.5 text-base placeholder:text-soft"
                />
              </label>
            )}
          </li>
        ))}
      </ol>
      <Tools
        label="Change the outline"
        className="mt-3"
        tools={[
          { icon: "swap", label: "Tell it another way", act: () => setTelling(true), disabled: busy },
          { icon: "bolt", label: "Make it bolder", act: () => ask("Make it bolder: a braver hook, and higher stakes, with nothing made up"), disabled: busy },
          { icon: "text", label: "Skip to the script", act: onSkip, disabled: busy },
        ]}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {telling && (
        <Formats
          close={() => setTelling(false)}
          onPick={(f) => {
            setTelling(false);
            ask(askFor(f));
          }}
        />
      )}
      <ActionBar>
        <Chat {...talk} disabled={busy} ideas={["What is weak here?", "Make it more personal"]} />
        <Button variant="primary" size="lg" disabled={busy} onClick={onNext}>
          Pick a hook
        </Button>
      </ActionBar>
    </div>
  );
}

/** First lines to choose from, each with its first picture. */
function Hooks({
  error,
  busy,
  onMore,
  onUse,
  onWrite,
  onBack,
  ...talk
}: TalkProps & { error: string; busy: boolean; onMore: () => void; onUse: (offer: Hook) => void; onWrite: (offer: Hook | null) => void; onBack: () => void }) {
  const { project, update } = useStudio();
  const { hooks, outline } = project.brief ?? {};
  const offers = hooks?.offers ?? [];
  const [own, setOwn] = useState("");
  const written = project.shots.some((s) => s.line.trim());
  useBackGuard(onBack);
  const mine = own.trim();
  const picked: Hook | undefined = mine ? { line: mine, why: "", seen: "result", see: "" } : offers.find((o) => o.line === hooks?.picked);
  const pick = (line: string) => update((p) => (p.brief?.hooks ? { brief: { ...p.brief, hooks: { ...p.brief.hooks, picked: line } } } : {}));
  return (
    <div className="page">
      <StepHead title="Pick a hook">The first line decides who stays. The script is built on it.</StepHead>
      {busy && <Busy stop={talk.onStop} />}
      <div role="group" aria-label="Hooks" className="grid gap-2">
        {offers.map((o) => (
          <button
            key={o.line}
            type="button"
            disabled={busy}
            aria-pressed={!mine && picked === o}
            onClick={() => {
              setOwn("");
              pick(o.line);
            }}
            className="rounded-3xl border border-rule px-5 py-4 text-left aria-pressed:border-ink aria-pressed:bg-butter"
          >
            <span className="block text-lg leading-7 font-semibold wrap-anywhere">{o.line}</span>
            {o.see && (
              <span className="mt-1.5 flex gap-2 text-sm">
                <Icon name="picture" size={16} className="mt-0.5 shrink-0" />
                {o.see}
              </span>
            )}
            {o.why && <span className="mt-1 block text-sm text-umber">{o.why}</span>}
          </button>
        ))}
        <input aria-label="Your own first line" placeholder="Or write your own first line" maxLength={300} value={own} onChange={(e) => setOwn(e.target.value)} className="field rounded-3xl! px-5! py-4!" />
      </div>
      <Tools
        label="Change the hooks"
        className="mt-3"
        tools={[
          { icon: "flip", label: "Five others", act: onMore, disabled: busy },
          !!outline && { icon: "spark", label: written ? "Write all of it again" : "Choose for me", act: () => onWrite(written ? (picked ?? null) : null), disabled: busy },
        ]}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <ActionBar>
        <Chat {...talk} disabled={busy} ideas={["Start with a question", "Shorter and sharper"]} />
        <Button variant="primary" size="lg" disabled={busy || !picked} onClick={() => picked && (written ? onUse(picked) : onWrite(picked))}>
          {written ? "Use this hook" : "Write the script"}
        </Button>
      </ActionBar>
    </div>
  );
}

/** Other shapes for the same material. */
function Formats({ onPick, close }: { onPick: (f: Format) => void; close: () => void }) {
  return (
    <Dialog open title="Tell it another way" onClose={close}>
      <ul className="grid">
        {FORMATS.map((f) => (
          <li key={f.id} className="border-b border-rule last:border-0">
            <button type="button" className="w-full py-3 text-left" onClick={() => onPick(f)}>
              <span className="block font-semibold">{f.name}</span>
              <span className="mt-0.5 block text-sm text-soft">{f.what}</span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

type Offer = AiResult<"openings">["openings"][number];

/** Other last lines, to pick one from. */
function Endings({ shots, onPick, close }: { shots: readonly Shot[]; onPick: (offer: Offer) => void; close: () => void }) {
  const { project } = useStudio();
  const { idea, tone, language: lang } = project;
  const [offers, setOffers] = useState<Offer[]>([]);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const [asked] = useState(() => ({
    task: "openings" as const,
    part: "ending" as const,
    faceless: !!project.faceless,
    about: aboutOf(myProfile()),
    idea: idea.trim().slice(0, 4000),
    tone,
    lang,
    script: shots.map((s) => s.line.trim().slice(0, 600)).filter(Boolean).slice(0, 20),
  }));
  useEffect(() => {
    const control = new AbortController();
    askAi(asked, control.signal).then(
      ({ openings }) => {
        if (!control.signal.aborted) setOffers(openings.slice(0, 5));
      },
      (e: unknown) => {
        if (!control.signal.aborted) setError(errorText(e));
      },
    );
    return () => control.abort();
  }, [asked, errorText]);
  return (
    <Dialog open title="Pick an ending" onClose={close}>
      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : offers.length ? (
        <ul className="grid">
          {offers.map((o) => (
            <li key={o.line} className="border-b border-rule last:border-0">
              <button type="button" className="w-full py-4 text-left" onClick={() => onPick(o)}>
                <span className="block text-lg leading-7 font-semibold wrap-anywhere">{o.line}</span>
                <span className="mt-1 block text-sm text-soft">{o.why}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="flex items-center gap-3 py-6">
          <span className="spinner" />
          Trying a few ways to end…
        </p>
      )}
    </Dialog>
  );
}

/** Where a line's facts come from. */
function Sources({ sources }: { sources: readonly Source[] }) {
  return (
    <p className="-mt-2 flex flex-wrap items-center gap-x-3 pb-1 text-sm text-soft">
      Source:
      {sources.map((s) => (
        <a
          key={s.url}
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 max-w-60 items-center underline underline-offset-4"
        >
          <span className="truncate">{s.title}</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </p>
  );
}

type Rewrite = "shorter" | "punchier" | "plainer";

/** Everything that can be done to one line, under it. */
function LineTools({ n, of, writes, busy, noting, onRewrite, onNote, onMove, onDelete }: {
  n: number;
  of: number;
  writes: boolean;
  busy: boolean;
  noting: boolean;
  onRewrite: (how: Rewrite) => void;
  onNote: () => void;
  onMove: (by: 1 | -1) => void;
  onDelete: () => void;
}) {
  return (
    <Tools
      label={`Line ${n}`}
      tight
      className="mb-3"
      tools={[
        writes && { icon: "shorter", label: "Shorter", disabled: busy, act: () => onRewrite("shorter") },
        writes && { icon: "bolt", label: "Punchier", disabled: busy, act: () => onRewrite("punchier") },
        writes && { icon: "plain", label: "Plainer", disabled: busy, act: () => onRewrite("plainer") },
        { icon: "note", label: "Note", on: noting, act: onNote },
        n > 1 && { icon: "up", label: "Up", disabled: busy, act: () => onMove(-1) },
        n < of && { icon: "down", label: "Down", disabled: busy, act: () => onMove(1) },
        { icon: "trash", label: "Delete", danger: true, disabled: busy, act: onDelete },
      ]}
    />
  );
}

/** The script, one line per shot. */
function Lines({
  problem,
  revising,
  ask,
  onHook,
  onLanguage,
  onApprove,
  onFilm,
  ...talk
}: TalkProps & {
  problem: string;
  revising: boolean;
  ask: (text: string) => void;
  onHook: () => void;
  onLanguage: (language: string) => void;
  onApprove: () => void;
  onFilm: () => void;
}) {
  const { project, ai, update, removeClip } = useStudio();
  const rail = useRail();
  const { tone } = project;
  const [initial] = useState(() => prompts.map(() => newShot()));
  const shots = project.shots.length ? project.shots : initial;
  const [selected, select] = useState("");
  const current = Math.max(
    0,
    shots.findIndex((s) => s.id === selected),
  );
  const active = shots[current];
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const [rewriting, setBusy] = useState(false);
  const busy = rewriting || revising;
  const [undos, setUndos] = useState<Record<string, Required<Pick<Shot, "line" | "sources">> & { result: string }>>({});
  const [noting, setNoting] = useState(false);
  const [open, setOpen] = useState<"ending" | "telling" | "language" | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const pendingFocus = useRef<{ id: string; pos: number } | null>(null);
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const field = document.getElementById(target.id);
    if (field instanceof HTMLTextAreaElement) {
      field.focus();
      field.setSelectionRange(target.pos, target.pos);
    }
    pendingFocus.current = null;
  }, [shots]);
  const total = shots.reduce((sum, s) => sum + speakingSeconds(s.line), 0);
  const started = shots.some((s) => s.line.trim() || s.clipId);
  const longLine = shots.some((s) => countWords(s.line) > 22 && splitIntoLines(s.line).length > 1);
  function replace(next: Shot[], focus?: Shot, pos = 0) {
    if (focus) {
      select(focus.id);
      pendingFocus.current = { id: focus.id, pos };
    }
    update({ shots: next });
  }
  function edit(index: number, patch: Partial<Shot>) {
    replace(
      shots.map((s, i) => {
        if (i !== index) return s;
        // A source backs what the line said, not a new number, nor whatever is written after emptying it.
        const stale = patch.line !== undefined && (!patch.line.trim() || figures(patch.line) !== figures(s.line));
        return { ...s, ...(stale ? { sources: [] } : {}), ...patch };
      }),
    );
  }
  function remove(i: number) {
    if (shots[i].clipId && !window.confirm("Delete this line and its clip?")) return;
    if (shots[i].clipId) removeClip(shots[i].id);
    const next = shots.filter((_, j) => j !== i);
    if (!next.length) next.push(newShot());
    const target = next[Math.max(0, i - 1)];
    replace(next, target, target.line.length);
  }
  function move(i: number, by: number) {
    const next = shots.slice();
    next.splice(i, 1);
    next.splice(i + by, 0, shots[i]);
    replace(next, shots[i]);
  }
  function split(i: number, lines: string[], enter = false) {
    if (!lines.length) return;
    const parts = lines.map((line, j) => (j === 0 ? { ...shots[i], line } : newShot(line)));
    const last = parts[parts.length - 1];
    const rest = shots.slice(i + 1);
    if (
      enter &&
      lines[1] === "" &&
      rest[0] &&
      !rest[0].line &&
      !rest[0].clipId &&
      !rest[0].direction
    )
      rest.shift();
    if (!enter)
      while (rest.length && !rest.at(-1)?.line && !rest.at(-1)?.clipId && !rest.at(-1)?.direction)
        rest.pop();
    replace([...shots.slice(0, i), ...parts, ...rest], last, enter ? 0 : last.line.length);
  }
  function splitScript() {
    const next = shots.flatMap((s) => {
      const lines = splitIntoLines(s.line);
      if (!lines.length) return s.clipId || s.direction ? [s] : [];
      return lines.map((line, i) => (i === 0 ? { ...s, line } : newShot(line)));
    });
    replace(next, next[0]);
  }
  const written = shots.filter((s) => s.line.trim());
  const approved = isApproved(shots);
  /** The lines the last change touched. */
  const { before } = talk.undo;
  const same = (s: Shot) => !!before?.shots.some((b) => b.line === s.line);
  // Marking every line of a new script would mark nothing.
  const partly = shots.some(same);
  const changed = (s: Shot) => partly && !same(s);
  function upload() {
    update({ shots: [newShot()], step: "shoot" });
  }
  async function assist(how: Rewrite) {
    if (active.line.length > 600) {
      setError("Shorten this line to 600 characters before rewriting it.");
      return;
    }
    setError("");
    setBusy(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const script = shots
        .map((s) => s.line.slice(0, 600))
        .filter(Boolean)
        .slice(0, 20);
      const { line } = await askAi({ task: "rewrite", how, line: active.line, tone, lang: project.language, script }, controller.signal);
      if (controller.signal.aborted) return;
      setUndos((previous) => ({ ...previous, [active.id]: { line: active.line, sources: active.sources ?? [], result: line } }));
      edit(current, { line });
    } catch (e) {
      if (!controller.signal.aborted) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  /** It goes in as a rewrite of the last line, so it can be undone the same way. */
  function end(offer: Offer) {
    setOpen(null);
    const old = shots.findLast((s) => s.line.trim());
    if (!old) return;
    const line = offer.line.trim();
    setUndos((previous) => ({ ...previous, [old.id]: { line: old.line, sources: old.sources ?? [], result: line } }));
    replace(reworded(shots, old.id, line));
  }
  const said = project.brief?.chat.findLast((m) => m.from === "app")?.text;
  return (
    <div className="page">
      <StepHead title={project.brief?.chat.length ? "Your script" : "Write it"} aside={total > 0 && `${Math.round(total)}s`} />
      {ai && written.length > 0 && (
        <Tools
          label="Whole script"
          className="mb-2"
          tools={[
            { icon: "bolt", label: "New hook", act: onHook, disabled: busy },
            { icon: "flag", label: "New ending", act: () => setOpen("ending"), disabled: busy },
            { icon: "swap", label: "Retell it", act: () => setOpen("telling"), disabled: busy },
            { icon: "shorter", label: "Shorten it", act: () => ask("Make it shorter"), disabled: busy },
            { icon: "book", label: "Add a fact", act: () => ask("Add a fact with a source"), disabled: busy },
            { icon: "globe", label: SPOKEN_NAMES[project.language as Spoken] ?? "Language", act: () => setOpen("language"), disabled: busy },
          ]}
        />
      )}
      {revising && <Busy stop={talk.onStop} />}
      {said && !rail && !revising && <p className="mb-2 text-sm text-soft">{said}</p>}
      <ol className="grid">
        {shots.map((s, i) => {
          const chosen = active.id === s.id;
          const undo = undos[s.id];
          return (
            <li
              key={s.id}
              className={`border-b border-rule transition-colors ${changed(s) ? "-mx-3 rounded-2xl bg-butter px-3" : ""}`}
              onFocus={() => {
                if (!chosen) select(s.id);
              }}
            >
              <div className="flex items-start gap-2">
                <Grow
                  id={s.id}
                  aria-label={`Line ${i + 1}`}
                  readOnly={busy}
                  className="min-h-16 min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-4 text-lg leading-8 outline-none! placeholder:text-soft"
                  placeholder={prompts[i] ?? "Your next line"}
                  value={s.line}
                  onChange={(e) => {
                    edit(i, { line: e.target.value });
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (busy || !/[\r\n]/.test(text)) return;
                    e.preventDefault();
                    const { selectionStart, selectionEnd } = e.currentTarget;
                    split(
                      i,
                      splitIntoLines(
                        s.line.slice(0, selectionStart) + text + s.line.slice(selectionEnd),
                      ),
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || busy) return;
                    const { selectionStart, selectionEnd } = e.currentTarget;
                    if (e.key === "Enter") {
                      e.preventDefault();
                      split(
                        i,
                        [s.line.slice(0, selectionStart), s.line.slice(selectionEnd)],
                        true,
                      );
                    } else if (e.key === "Backspace" && !s.line && shots.length > 1) {
                      e.preventDefault();
                      remove(i);
                    }
                  }}
                />
              </div>
              {!!s.sources?.length && <Sources sources={s.sources} />}
              {chosen && (s.line.trim() || s.clipId) && (
                <>
                  <LineTools
                    n={i + 1}
                    of={shots.length}
                    writes={ai && !!s.line.trim()}
                    busy={busy}
                    noting={noting}
                    onRewrite={(how) => void assist(how)}
                    onNote={() => setNoting(!noting)}
                    onMove={(by) => move(i, by)}
                    onDelete={() => remove(i)}
                  />
                  {noting && (
                    <input
                      aria-label={`Direction for line ${i + 1}`}
                      placeholder="How to film it: close up, by the window"
                      value={s.direction}
                      maxLength={600}
                      onChange={(e) => edit(i, { direction: e.target.value })}
                      className="field mb-3"
                    />
                  )}
                  {rewriting && (
                    <p role="status" className="mb-3 text-sm text-soft">
                      Rewriting line…
                    </p>
                  )}
                  {error && <Notice tone="error">{error}</Notice>}
                </>
              )}
              {undo && s.line === undo.result && (
                <Button
                  variant="quiet"
                  className="mb-2 -ml-5"
                  onClick={() => {
                    edit(i, { line: undo.line, sources: undo.sources });
                    setUndos((previous) => {
                      const next = { ...previous };
                      delete next[s.id];
                      return next;
                    });
                  }}
                >
                  Undo rewrite
                </Button>
              )}
            </li>
          );
        })}
      </ol>
      <div className="mt-2 -ml-5 flex flex-wrap">
        {started ? (
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => {
              const s = newShot();
              replace([...shots, s], s);
            }}
          >
            <Icon name="plus" />
            Add line
          </Button>
        ) : (
          <Button variant="quiet" onClick={upload}>
            <Icon name="upload" />I have a video
          </Button>
        )}
        {longLine && (
          <Button variant="quiet" disabled={busy} onClick={splitScript}>
            Split into lines
          </Button>
        )}
      </div>
      {total > MAX_REEL_SECONDS && <Notice tone="error">Too long for a reel. Lose a few lines.</Notice>}
      {problem && (
        <Notice
          tone="error"
          action={
            written.length > 0 && !approved ? (
              <Button className="text-sm" onClick={onFilm}>
                Film without a plan
              </Button>
            ) : undefined
          }
        >
          {problem}
        </Notice>
      )}
      {talk.undo.undo && !busy && !rail && (
        <Button className="mt-2 self-start" onClick={talk.undo.undo}>
          <Icon name="flip" />
          Undo the last change
        </Button>
      )}
      {open === "ending" && <Endings shots={shots} onPick={end} close={() => setOpen(null)} />}
      {open === "telling" && (
        <Formats
          close={() => setOpen(null)}
          onPick={(f) => {
            setOpen(null);
            ask(askFor(f));
          }}
        />
      )}
      <Dialog open={open === "language"} title="Language of the video" onClose={() => setOpen(null)}>
        {SPOKEN.map((l) => (
          <Row
            key={l}
            icon={l === project.language ? "check" : "globe"}
            label={SPOKEN_NAMES[l]}
            aria-pressed={l === project.language}
            onClick={() => {
              setOpen(null);
              onLanguage(l);
            }}
          />
        ))}
      </Dialog>
      <ActionBar>
        {ai && written.length > 0 && <Chat {...talk} disabled={busy} ideas={["What is weak here?", "Make it more personal"]} />}
        {ai && written.length > 0 && !approved ? (
          <Button variant="primary" size="lg" disabled={busy} onClick={onApprove}>
            Approve script
          </Button>
        ) : (
          <Button variant="primary" size="lg" disabled={!started || busy} onClick={onFilm}>
            Film it
          </Button>
        )}
      </ActionBar>
    </div>
  );
}
