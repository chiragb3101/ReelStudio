"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { askAi } from "@/core/ai";
import type { AiResult } from "@/core/ai-contract";
import { askFor, FORMATS, type Format } from "@/core/formats";
import { aboutOf, myProfile } from "@/core/profile";
import { countWords, figures, isApproved, newShot, speakingSeconds, splitIntoLines, withoutLost } from "@/core/project";
import { MAX_REEL_SECONDS, type Shot, type Source } from "@/core/types";
import { useMaker } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { Idea, Questions, Working } from "./idea";
import {
  ActionBar,
  Button,
  Dialog,
  Icon,
  IconButton,
  Notice,
  Row,
  StepHead,
  useErrorText,
} from "./kit";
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

/** Idea, then questions, then a script that is worked on until the person approves it. */
export function WriteStep() {
  const { project, ai, update, peek } = useStudio();
  const { advance } = useRewards();
  const maker = useMaker();
  const [byHand, setByHand] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const { brief, shots } = project;

  async function run(work: () => Promise<boolean>): Promise<boolean> {
    setError("");
    try {
      return await work();
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }
  async function next() {
    if (brief && brief.about === project.idea.trim() && brief.questions.length + brief.assets.length) {
      return update({ brief: { ...brief, at: 0 } });
    }
    // Nothing to ask is fine too: then it goes straight to writing.
    if (!(await run(maker.question))) return;
    const asked = peek().brief;
    if (asked && !asked.questions.length && !asked.assets.length) await run(() => maker.script());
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
  // While a script is being changed it stays on screen, with the conversation.
  if (making && !(making.stage === "writing" && shots.length)) return <Working making={making} stop={maker.stop} />;
  if (choosing) return <SetupFlow onDone={() => void approve()} onBack={() => setChoosing(false)} />;
  if (ai && !byHand && !shots.length) {
    if (brief && brief.questions.length + brief.assets.length > 0 && brief.at >= 0) {
      return (
        <Questions
          brief={brief}
          error={error}
          onDone={() => void run(() => maker.script())}
          onBack={() => update((p) => ({ brief: { ...(p.brief ?? brief), at: -1 } }))}
        />
      );
    }
    return (
      <Idea
        error={error}
        onNext={() => void next()}
        onWrite={() => setByHand(true)}
        onVideo={() => update({ shots: [newShot()], step: "shoot" })}
      />
    );
  }
  return (
    <Lines
      problem={error}
      revising={!!making}
      onAsk={(ask) => run(() => maker.script(ask))}
      onStop={maker.stop}
      onApprove={() => void approve()}
      onIdea={() => {
        setByHand(false);
        update({ shots: [] });
      }}
      onFilm={() => {
        update({ shots: peek().shots.filter((s) => s.line.trim() || s.clipId || s.direction) });
        advance("shoot");
      }}
    />
  );
}

type Part = "opening" | "ending";

const IDEAS = ["Make it shorter", "Add a fact with a source"];

/** Asking for changes, next to the script they change. */
function Chat({
  revising,
  onAsk,
  onStop,
  onOther,
}: {
  revising: boolean;
  onAsk: (ask: string) => Promise<boolean>;
  onStop: () => void;
  onOther: (part: Part) => void;
}) {
  const { project } = useStudio();
  const chat = project.brief?.chat ?? [];
  const [ask, setAsk] = useState("");
  const [all, showAll] = useState(false);
  const [sent, setSent] = useState("");
  const [telling, setTelling] = useState(false);
  const shown = all ? chat : chat.slice(-2);
  async function send(text: string) {
    const wish = text.trim();
    if (wish.length < 2 || revising) return;
    setAsk("");
    setSent(wish);
    // What was asked comes back into the field if it did not work.
    if (!(await onAsk(wish))) setAsk((now) => now || wish);
    setSent("");
  }
  const bubble = (from: "you" | "app") =>
    `max-w-[85%] rounded-3xl px-4 py-2.5 wrap-anywhere ${from === "you" ? "self-end bg-ink text-white" : "self-start bg-mist"}`;
  return (
    <section aria-label="Improve the script" className="mt-6">
      {chat.length > 2 && !all && (
        <Button variant="quiet" className="mb-1 -ml-5 text-sm" onClick={() => showAll(true)}>
          Earlier messages
        </Button>
      )}
      <div aria-live="polite" className="flex flex-col gap-2">
        {shown.map((m, i) => (
          <p key={chat.length - shown.length + i} className={bubble(m.from)}>
            <span className="sr-only">{m.from === "you" ? "You: " : "ReelStudio: "}</span>
            {m.text}
          </p>
        ))}
        {revising && (
          <>
            {sent && <p className={bubble("you")}>{sent}</p>}
            <p className={`flex items-center gap-3 ${bubble("app")}`}>
              <span className="spinner" />
              Working on it…
              <button type="button" className="min-h-11 px-2 font-semibold" onClick={onStop}>
                Stop
              </button>
            </p>
          </>
        )}
      </div>
      {chat.length < 3 && !revising && (
        <div role="group" aria-label="Suggestions" className="-mx-6 mt-3 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]">
          <button type="button" className="chip shrink-0" onClick={() => onOther("opening")}>
            Other openings
          </button>
          <button type="button" className="chip shrink-0" onClick={() => onOther("ending")}>
            Other endings
          </button>
          <button type="button" className="chip shrink-0" onClick={() => setTelling(true)}>
            Tell it another way
          </button>
          {IDEAS.map((t) => (
            <button key={t} type="button" className="chip shrink-0" onClick={() => void send(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {telling && (
        <Formats
          close={() => setTelling(false)}
          onPick={(f) => {
            setTelling(false);
            void send(askFor(f));
          }}
        />
      )}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(ask);
        }}
      >
        <input
          aria-label="Ask for a change"
          placeholder="Ask for a change"
          maxLength={1000}
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
          className="field"
        />
        <IconButton label="Send" type="submit" variant="secondary" disabled={revising || ask.trim().length < 2}>
          <Icon name="up" />
        </IconButton>
      </form>
    </section>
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

const PARTS: Record<Part, { title: string; wait: string }> = {
  opening: { title: "Pick an opening", wait: "Trying a few ways to begin…" },
  ending: { title: "Pick an ending", wait: "Trying a few ways to end…" },
};

type Offer = AiResult<"openings">["openings"][number];

/** Different ways to begin or end, to pick one from. */
function Others({ part, shots, onPick, close }: { part: Part; shots: readonly Shot[]; onPick: (offer: Offer) => void; close: () => void }) {
  const { project } = useStudio();
  const { idea, tone, language: lang } = project;
  const [offers, setOffers] = useState<Offer[]>([]);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const [asked] = useState(() => ({
    task: "openings" as const,
    part,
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
    <Dialog open title={PARTS[part].title} onClose={close}>
      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : offers.length ? (
        <ul className="grid">
          {offers.map((o) => (
            <li key={o.line} className="border-b border-rule last:border-0">
              <button type="button" className="w-full py-4 text-left" onClick={() => onPick(o)}>
                <span className="block text-lg leading-7 font-semibold wrap-anywhere">{o.line}</span>
                {part === "opening" && o.see && <span className="mt-1 block text-sm wrap-anywhere">On screen: {o.see}</span>}
                <span className="mt-1 block text-sm text-soft">{o.why}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="flex items-center gap-3 py-6">
          <span className="spinner" />
          {PARTS[part].wait}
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

/** The script, one line per shot. */
function Lines({
  problem,
  revising,
  onAsk,
  onStop,
  onApprove,
  onFilm,
  onIdea,
}: {
  problem: string;
  revising: boolean;
  onAsk: (ask: string) => Promise<boolean>;
  onStop: () => void;
  onApprove: () => void;
  onFilm: () => void;
  onIdea: () => void;
}) {
  const { project, ai, clips, update, removeClip } = useStudio();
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
  const [menu, setMenu] = useState(false);
  const [other, setOther] = useState<Part>();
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
  /** The script before the last change that was asked for, and the lines that change touched. */
  const [before, setBefore] = useState<Shot[] | null>(null);
  const changed = (s: Shot) => !!before && !before.some((b) => b.line === s.line);
  async function change(ask: string) {
    const was = shots;
    const done = await onAsk(ask);
    if (done) setBefore(was);
    return done;
  }
  function upload() {
    update({ shots: [newShot()], step: "shoot" });
  }
  async function assist(how: "shorter" | "punchier" | "plainer") {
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
      setMenu(false);
    } catch (e) {
      if (!controller.signal.aborted) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  /** It goes in as a rewrite of the first or last line, so it can be undone the same way. */
  function swapIn(part: Part, offer: Offer) {
    const line = offer.line.trim();
    setOther(undefined);
    const i = part === "opening" ? shots.findIndex((s) => s.line.trim()) : shots.findLastIndex((s) => s.line.trim());
    const old = shots[i];
    if (!old) return;
    setUndos((previous) => ({ ...previous, [old.id]: { line: old.line, sources: old.sources ?? [], result: line } }));
    // A figure taken from another line brings that line's source along.
    const numbers = new Set(figures(line).split(" ").filter(Boolean));
    const from = shots.flatMap((s) => (figures(s.line).split(" ").some((n) => numbers.has(n)) ? (s.sources ?? []) : []));
    edit(i, {
      line,
      sources: from.filter((s, at) => from.findIndex((x) => x.url === s.url) === at).slice(0, 6),
      ...(part === "opening" && offer.see ? { opening: { line, seen: offer.seen, see: offer.see.trim().slice(0, 300), sound: "" } } : {}),
    });
  }
  const stopAsking = () => {
    request.current?.abort();
    setError("");
  };
  return (
    <div className="page">
      <StepHead title={project.brief?.chat.length ? "Your script" : "Write it"} aside={total > 0 && `${Math.round(total)}s`} />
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
                {chosen && (s.line.trim() || s.clipId) ? (
                  <IconButton
                    label={`Options for line ${i + 1}`}
                    className="mt-2.5 -mr-3 text-soft"
                    disabled={busy}
                    onClick={() => setMenu(true)}
                  >
                    <Icon name="more" size={22} />
                  </IconButton>
                ) : (
                  // Same width either way, so lines do not re-wrap when selected.
                  <span className="w-8 shrink-0" />
                )}
              </div>
              {!!s.sources?.length && <Sources sources={s.sources} />}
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
          <>
            {ai && (
              <Button variant="quiet" onClick={onIdea}>
                <Icon name="spark" />
                Start from an idea
              </Button>
            )}
            <Button variant="quiet" onClick={upload}>
              <Icon name="upload" />I have a video
            </Button>
          </>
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
      {before && !busy && (
        <Button
          variant="quiet"
          className="mt-2 -ml-5 self-start"
          onClick={() => {
            // Footage of a line that was dropped may be gone from this device by now.
            replace(before.map((s) => withoutLost(s, clips)));
            setBefore(null);
          }}
        >
          Undo the last change
        </Button>
      )}
      {ai && written.length > 0 && <Chat revising={revising} onAsk={change} onStop={onStop} onOther={setOther} />}
      {other && <Others part={other} shots={shots} onPick={(line) => swapIn(other, line)} close={() => setOther(undefined)} />}
      <ActionBar>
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
      <Dialog
        open={menu}
        title={`Line ${current + 1}`}
        onClose={() => {
          stopAsking();
          setMenu(false);
        }}
      >
        <label className="block text-sm text-soft">
          Note for filming
          <input
            aria-label={`Direction for line ${current + 1}`}
            placeholder="Close up, by the window"
            value={active.direction}
            onChange={(e) => edit(current, { direction: e.target.value })}
            className="field mt-2"
          />
        </label>
        {ai && active.line.trim() && (
          <div role="group" aria-label="Rewrite this line" className="mt-4 flex gap-2 *:flex-1">
            {(["shorter", "punchier", "plainer"] as const).map((h) => (
              <Button key={h} className="px-2 capitalize" disabled={busy} onClick={() => assist(h)}>
                {h}
              </Button>
            ))}
          </div>
        )}
        {rewriting && (
          <p role="status" className="mt-3 text-sm text-soft">
            Rewriting line…
          </p>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <div className="mt-4">
          {ai && active === written[0] && (
            <Row
              icon="spark"
              label="Other openings"
              disabled={busy}
              onClick={() => {
                setMenu(false);
                setOther("opening");
              }}
            />
          )}
          {ai && written.length > 1 && active === written.at(-1) && (
            <Row
              icon="spark"
              label="Other endings"
              disabled={busy}
              onClick={() => {
                setMenu(false);
                setOther("ending");
              }}
            />
          )}
          {current > 0 && <Row icon="up" label="Move up" disabled={busy} onClick={() => move(current, -1)} />}
          {current < shots.length - 1 && (
            <Row icon="down" label="Move down" disabled={busy} onClick={() => move(current, 1)} />
          )}
          <Row
            icon="trash"
            label="Delete line"
            danger
            disabled={busy}
            onClick={() => {
              setMenu(false);
              remove(current);
            }}
          />
        </div>
      </Dialog>
    </div>
  );
}
