"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { askAi } from "@/core/ai";
import { newShot, speakingSeconds, splitIntoLines } from "@/core/project";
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
  Tab,
  timecode,
  useErrorText,
} from "./kit";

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
    const shot = newShot();
    update({
      shots: started
        ? [...shots.filter((s) => s.line.trim() || s.clipId || s.direction), shot]
        : [shot],
      step: "shoot",
    });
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
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-2">
        <StepHead title="Write">
          {started
            ? "One line per shot. Write it how you’d say it."
            : "Write it, film it line by line, download a captioned reel."}
        </StepHead>
        <Button disabled={busy} onClick={upload} className="mb-4 md:mt-3">
          <Icon name="upload" />I already have a video
        </Button>
      </div>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <label htmlFor="idea" className="mb-2 block text-lg font-bold">
            What do you want people to take away?
          </label>
          <Grow
            id="idea"
            value={idea}
            onChange={(e) => update({ idea: e.target.value })}
            onPaste={(e) => {
              if (started || idea.trim()) return;
              const text = e.clipboardData.getData("text");
              if (!/[\r\n]/.test(text)) return;
              const rows = splitIntoLines(text).map((line) => newShot(line));
              if (!rows.length) return;
              e.preventDefault();
              replace(rows, rows[0]);
            }}
            placeholder="Jot down your idea or paste a script…"
            className="block min-h-24 w-full resize-none rounded-sm bg-white px-5 py-4 text-lg shadow-[inset_0_0_0_1px_var(--color-rule)] placeholder:text-soft"
          />
          <div className="mt-4 mb-1 flex flex-wrap items-center justify-between gap-x-2">
            <h2 className="text-lg font-bold">
              Script{" "}
              <span className="ml-1 font-mono text-sm font-normal text-soft">
                {timecode(total)} / 01:00
              </span>
            </h2>
            <div className="flex gap-1">
              <Button
                className="px-1"
                variant="quiet"
                disabled={busy || (!idea.trim() && !started)}
                onClick={splitScript}
              >
                Split into lines
              </Button>
              {ai && (
                <Button
                  disabled={busy || idea.trim().length < 3}
                  onClick={() => {
                    setError("");
                    setDraft(true);
                  }}
                >
                  Draft it for me
                </Button>
              )}
            </div>
          </div>
          {total > 60 && (
            <Notice tone={total > MAX_REEL_SECONDS ? "error" : "info"}>
              {total > MAX_REEL_SECONDS
                ? "Over the 3 minute limit. Shorten the script or trim clips in Cut."
                : "Aim for a minute. You can go up to 3 minutes."}
            </Notice>
          )}
          <ol className="divide-y divide-rule rounded-sm border border-rule bg-white">
            {shots.map((s, i) => {
              const chosen = active.id === s.id;
              const undo = undos[s.id];
              const clip = s.clipId ? clips.get(s.clipId) : undefined;
              return (
                <li
                  key={s.id}
                  className="flex items-start gap-2 py-2 pr-2 md:gap-4 md:pr-3"
                  onFocus={() => {
                    if (!chosen) {
                      select(s.id);
                      setRewrite(false);
                    }
                  }}
                >
                  <div className="mt-1">
                    <Tab n={i + 1} active={chosen} />
                    {clip && (
                      <span className="ml-2 block h-10 w-7 overflow-hidden rounded-[3px]">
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
                        className="min-h-11 min-w-0 flex-1 resize-none overflow-hidden rounded-[2px] py-2 focus-visible:outline-2 focus-visible:outline-offset-1 text-[17px] leading-7 font-medium placeholder:font-normal placeholder:text-soft"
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
                      <span className="mt-3 font-mono text-xs text-soft">
                        {Math.round(speakingSeconds(s.line))}s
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
                          className="min-h-11 min-w-24 flex-1 text-base text-soft placeholder:text-soft md:text-sm"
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
                                      className="px-2 capitalize"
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
                                  className="px-1"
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
          <Button
            variant="quiet"
            disabled={busy}
            className="mt-1"
            onClick={() => {
              const s = newShot();
              replace([...shots, s], s);
            }}
          >
            <Icon name="plus" />
            Add line
          </Button>
          <ActionBar>
            <span className="text-sm text-soft">Aim for 60s · 3 min max</span>
            <Button
              variant="primary"
              size="lg"
              disabled={!started || busy}
              onClick={() =>
                update({
                  shots: shots.filter((s) => s.line.trim() || s.clipId || s.direction),
                  step: "shoot",
                })
              }
            >
              Shoot <Icon name="arrow" />
            </Button>
          </ActionBar>
        </div>
        <aside className="sticky top-6 hidden lg:block">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-lg font-bold">Prompter</h2>
            <span className="font-mono text-xs text-soft">9:16</span>
          </div>
          <div className="relative flex aspect-9/16 flex-col justify-between overflow-hidden rounded-sm bg-signal p-6">
            <div className="flex justify-between font-mono text-sm">
              <span>LINE {String(current + 1).padStart(2, "0")}</span>
              <span>{timecode(speakingSeconds(active.line))}</span>
            </div>
            <div className="my-4 overflow-y-auto wrap-anywhere" key={active.id}>
              {active.line.trim() ? (
                <p className="text-3xl leading-tight font-bold tracking-tight">{active.line}</p>
              ) : (
                <>
                  <div className="mb-3 font-display text-[64px] leading-[.93] font-bold uppercase">
                    {prompts[current]?.[0] ?? "Next line"}
                  </div>
                  <p className="text-xl leading-tight font-medium">
                    {prompts[current]?.[1] ?? "What comes next?"}
                  </p>
                </>
              )}
            </div>
            <div className="border-t border-ink pt-3 text-sm font-medium wrap-anywhere">
              {active.direction || "Read this line as you record."}
            </div>
          </div>
        </aside>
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
              className="block w-full border-l-4 border-transparent px-3 py-2 text-left aria-pressed:border-signal aria-pressed:bg-paper"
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
    </>
  );
}
