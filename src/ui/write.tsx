"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { askAi } from "@/core/ai";
import { countWords, newShot, speakingSeconds, splitIntoLines } from "@/core/project";
import { MAX_REEL_SECONDS, TONES, type Shot } from "@/core/types";
import { useStudio } from "@/state/studio";
import {
  ActionBar,
  Button,
  Dialog,
  Icon,
  IconButton,
  Notice,
  Poster,
  StepHead,
  useErrorText,
} from "./kit";
import { useRewards } from "./rewards";

const prompts = [
  ["Hook", "What would make someone stop scrolling?"],
  ["What happened", "Take us to the moment something changed."],
  ["Proof", "Which detail makes it real?"],
  ["Takeaway", "What should we remember?"],
];
const tones = {
  direct: ["Straight to it", "Start your day without a screen."],
  story: ["Tell a story", "Yesterday, I left my phone in the kitchen."],
  teach: ["Teach me", "Here’s how to break the morning scroll."],
  provoke: ["Challenge me", "Your phone gets the best hour of your day."],
  chatty: ["Talk to a friend", "So, I tried a phone-free morning."],
  rally: ["Get us moving", "Let’s take our mornings back together."],
};

/** A word on the script so far. The lengths are about holding attention, not a score. */
function coach(lines: number, seconds: number): string {
  if (!lines) return "Start with a line that stops the scroll. One is enough.";
  if (seconds > MAX_REEL_SECONDS) return "Too long for a reel. Lose a few lines.";
  if (seconds > 60) return "Getting long. The best ones are under a minute.";
  if (seconds >= 15) return "That’s a great length. Film it whenever you like.";
  return lines === 1 ? "There’s your hook. What happened next?" : "It’s coming together. Bring it home.";
}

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

export function WriteStep() {
  const { project, clips, ai, update, removeClip } = useStudio();
  const { idea, tone } = project;
  const { advance } = useRewards();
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
  const [draft, setDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [undos, setUndos] = useState<Record<string, { line: string; result: string }>>({});
  const [rewrite, setRewrite] = useState(false);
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
  const written = shots.filter((s) => s.line.trim()).length;
  const longLine = shots.some((s) => countWords(s.line) > 22 && splitIntoLines(s.line).length > 1);
  function replace(next: Shot[], focus?: Shot, pos = 0) {
    if (focus) {
      select(focus.id);
      pendingFocus.current = { id: focus.id, pos };
    }
    update({ shots: next });
  }
  function edit(index: number, patch: Partial<Shot>) {
    replace(shots.map((s, i) => (i === index ? { ...s, ...patch } : s)));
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
    if (!started) {
      const next = splitIntoLines(idea).map((line) => newShot(line));
      if (next.length) replace(next, next[0]);
      return;
    }
    const next = shots.flatMap((s) => {
      const lines = splitIntoLines(s.line);
      if (!lines.length) return s.clipId || s.direction ? [s] : [];
      return lines.map((line, i) => (i === 0 ? { ...s, line } : newShot(line)));
    });
    replace(next, next[0]);
  }
  function upload() {
    update({ shots: [newShot()], step: "shoot" });
  }
  async function assist(how?: "shorter" | "punchier" | "plainer") {
    if (
      !how &&
      started &&
      !window.confirm("Replace your written lines with a new draft? Your clips will stay in order.")
    )
      return;
    if (how && active.line.length > 600) {
      setError("Shorten this line to 600 characters before rewriting it.");
      return;
    }
    if (!how && idea.trim().length > 4000) {
      setError("Shorten your idea to 4,000 characters before drafting.");
      return;
    }
    setError("");
    setBusy(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      if (how) {
        const { line } = await askAi(
          {
            task: "rewrite",
            how,
            line: active.line,
            tone,
            script: shots
              .map((s) => s.line.slice(0, 600))
              .filter(Boolean)
              .slice(0, 20),
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setUndos((previous) => ({ ...previous, [active.id]: { line: active.line, result: line } }));
        edit(current, { line });
        setRewrite(false);
      } else {
        const result = await askAi({ task: "draft", idea, tone }, controller.signal);
        if (controller.signal.aborted) return;
        const next = result.shots.map((s, i) => ({ ...(shots[i] ?? newShot()), ...s }));
        replace([...next, ...shots.slice(next.length).filter((s) => s.clipId)], next[0]);
        setDraft(false);
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto flex w-full max-w-2xl grow flex-col">
      <div className="px-4 md:px-0">
        <StepHead
          title="Write it"
          meter={{ value: total / 60, label: `${Math.round(total)}s of 60s` }}
        >
          {coach(written, total)}
        </StepHead>
      </div>
      <div className="sheet">
          {(ai || idea.trim()) && (
            <div className="mb-4">
              <label htmlFor="idea" className="mb-2 block font-display text-lg font-bold">
                What’s it about?
              </label>
              <Grow
                id="idea"
                value={idea}
                onChange={(e) => update({ idea: e.target.value })}
                placeholder="Your idea, in a few words"
                className="field resize-none"
              />
              <div className="mt-2 flex justify-end gap-2">
                {ai ? (
                  <Button
                    disabled={busy || idea.trim().length < 3}
                    onClick={() => {
                      setError("");
                      setDraft(true);
                    }}
                  >
                    Draft it for me
                  </Button>
                ) : (
                  !started && <Button onClick={splitScript}>Split into lines</Button>
                )}
              </div>
            </div>
          )}
          <ol className="grid gap-2.5">
            {shots.map((s, i) => {
              const chosen = active.id === s.id;
              const undo = undos[s.id];
              const clip = s.clipId ? clips.get(s.clipId) : undefined;
              return (
                <li
                  key={s.id}
                  className={`flex items-start gap-3 rounded-3xl py-2 pr-3 pl-2.5 transition-colors ${chosen ? "bg-white ring-3 ring-signal ring-inset" : "bg-mist"}`}
                  onFocus={() => {
                    if (!chosen) {
                      select(s.id);
                      setRewrite(false);
                    }
                  }}
                >
                  <div className="mt-1 grid justify-items-center gap-1">
                    <span
                      key={String(!!s.line.trim())}
                      className={`grid size-9 place-items-center rounded-full font-display text-lg font-bold ${s.line.trim() ? "animate-pop bg-signal" : "bg-white text-soft"}`}
                    >
                      {i + 1}
                    </span>
                    {clip && (
                      <span className="block h-10 w-7 overflow-hidden rounded-lg">
                        <Poster clip={clip} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <Grow
                        id={s.id}
                        aria-label={`Line ${i + 1}`}
                        readOnly={busy}
                        className="min-h-11 min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-2 outline-none! text-[17px] leading-7 font-medium placeholder:font-normal placeholder:text-soft"
                        placeholder={prompts[i]?.[0] ?? "Your next line"}
                        value={s.line}
                        onChange={(e) => edit(i, { line: e.target.value })}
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
                      <span className="mt-3 text-xs font-semibold text-soft tabular-nums">
                        {s.line.trim() && `${Math.round(speakingSeconds(s.line))}s`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center">
                      {(chosen || s.direction) && (
                        <input
                          aria-label={`Direction for line ${i + 1}`}
                          readOnly={busy}
                          placeholder="How to film it"
                          value={s.direction}
                          onChange={(e) => edit(i, { direction: e.target.value })}
                          className="min-h-11 min-w-24 flex-1 rounded-full bg-transparent text-base outline-offset-0 text-soft placeholder:text-soft md:text-sm"
                        />
                      )}
                      {chosen && (
                        <div className="ml-auto flex flex-wrap items-center">
                          {ai && s.line.trim() && (
                            <>
                              {rewrite ? (
                                <>
                                  {(["shorter", "punchier", "plainer"] as const).map((h) => (
                                    <Button
                                      key={h}
                                      className="px-3 capitalize"
                                      variant="quiet"
                                      disabled={busy}
                                      onClick={() => assist(h)}
                                    >
                                      {h}
                                    </Button>
                                  ))}
                                </>
                              ) : (
                                <Button
                                  variant="quiet"
                                  className="px-3"
                                  onClick={() => {
                                    setError("");
                                    setRewrite(true);
                                  }}
                                >
                                  Rewrite
                                </Button>
                              )}
                              {s.line === undo?.result && (
                                <Button
                                  variant="quiet"
                                  onClick={() => {
                                    edit(i, { line: undo.line });
                                    setUndos((previous) => {
                                      const next = { ...previous };
                                      delete next[s.id];
                                      return next;
                                    });
                                  }}
                                >
                                  Undo
                                </Button>
                              )}
                            </>
                          )}
                          <div className="ml-auto flex text-soft">
                            <IconButton
                              label={`Move line ${i + 1} up`}
                              disabled={!i || busy}
                              onClick={() => move(i, -1)}
                            >
                              <Icon name="up" />
                            </IconButton>
                            <IconButton
                              label={`Move line ${i + 1} down`}
                              disabled={i === shots.length - 1 || busy}
                              onClick={() => move(i, 1)}
                            >
                              <Icon name="down" />
                            </IconButton>
                            <IconButton
                              label={`Delete line ${i + 1}`}
                              disabled={busy}
                              onClick={() => remove(i)}
                            >
                              <Icon name="trash" />
                            </IconButton>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {busy && !draft && <p role="status">Rewriting line…</p>}
          {error && !draft && <Notice tone="error">{error}</Notice>}
          <div className="mt-3 flex flex-wrap gap-2 *:flex-1">
            <Button
              disabled={busy}
              onClick={() => {
                const s = newShot();
                replace([...shots, s], s);
              }}
            >
              <Icon name="plus" />
              Add line
            </Button>
            {longLine && (
              <Button disabled={busy} onClick={splitScript}>
                Split into lines
              </Button>
            )}
            {!started && (
              <Button disabled={busy} onClick={upload}>
                <Icon name="upload" />I have a video
              </Button>
            )}
          </div>
          {!started && (
            <p className="mt-4 text-center text-sm text-soft">
              Got a script? Paste it into the first line. Free, no account, and your video stays on this device.
            </p>
          )}
          <ActionBar>
            <Button
              variant="primary"
              size="lg"
              disabled={!started || busy}
              onClick={() => {
                update({ shots: shots.filter((s) => s.line.trim() || s.clipId || s.direction) });
                advance("shoot");
              }}
            >
              Film it <Icon name="arrow" />
            </Button>
          </ActionBar>
      </div>
      {ai && (
        <Dialog
          open={draft}
          title="Choose a tone"
          onClose={() => {
            request.current?.abort();
            setDraft(false);
            setError("");
          }}
        >
          {TONES.map((t) => (
            <button
              key={t}
              className="mb-2 block w-full rounded-3xl bg-mist px-4 py-3 text-left aria-pressed:bg-butter aria-pressed:ring-3 aria-pressed:ring-signal aria-pressed:ring-inset"
              aria-pressed={t === tone}
              onClick={() => update({ tone: t })}
            >
              <strong>{tones[t][0]}</strong>
              <span className="block text-sm text-soft">{tones[t][1]}</span>
            </button>
          ))}
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="primary" busy={busy} className="mt-4 w-full" onClick={() => assist()}>
            Draft it for me
          </Button>
        </Dialog>
      )}
    </div>
  );
}
