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
  Row,
  StepHead,
  useErrorText,
} from "./kit";
import { useRewards } from "./rewards";

const prompts = [
  "What would make someone stop scrolling?",
  "What happened next?",
  "What should they remember?",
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
  const { project, ai, update, removeClip } = useStudio();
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
  const [menu, setMenu] = useState(false);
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
        setMenu(false);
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
  const stopAsking = () => {
    request.current?.abort();
    setError("");
  };
  return (
    <div className="page">
      <StepHead title="Write it" aside={total > 0 && `${Math.round(total)}s`} />
      <ol className="grid">
        {shots.map((s, i) => {
          const chosen = active.id === s.id;
          const undo = undos[s.id];
          return (
            <li
              key={s.id}
              className="border-b border-rule"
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
              {undo && s.line === undo.result && (
                <Button
                  variant="quiet"
                  className="mb-2 -ml-5"
                  onClick={() => {
                    edit(i, { line: undo.line });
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
        {ai && (
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => {
              setError("");
              setDraft(true);
            }}
          >
            <Icon name="spark" />
            Draft it for me
          </Button>
        )}
        {longLine && (
          <Button variant="quiet" disabled={busy} onClick={splitScript}>
            Split into lines
          </Button>
        )}
      </div>
      {total > MAX_REEL_SECONDS && <Notice tone="error">Too long for a reel. Lose a few lines.</Notice>}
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
          Film it
        </Button>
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
        {busy && (
          <p role="status" className="mt-3 text-sm text-soft">
            Rewriting line…
          </p>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <div className="mt-4">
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
      {ai && (
        <Dialog
          open={draft}
          title="Draft it for me"
          onClose={() => {
            stopAsking();
            setDraft(false);
          }}
        >
          <label className="block text-sm text-soft">
            What’s it about?
            <textarea
              rows={3}
              value={idea}
              readOnly={busy}
              placeholder="Your idea, in a few words"
              onChange={(e) => update({ idea: e.target.value })}
              className="field mt-2 resize-none"
            />
          </label>
          <div role="group" aria-label="Tone" className="mt-4 flex flex-wrap gap-2">
            {TONES.map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={t === tone}
                className="min-h-11 rounded-full bg-mist px-4 text-sm aria-pressed:bg-ink aria-pressed:text-white"
                onClick={() => update({ tone: t })}
              >
                {tones[t][0]}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-soft">“{tones[tone][1]}”</p>
          {error && <Notice tone="error">{error}</Notice>}
          <Button
            variant="primary"
            size="lg"
            busy={busy}
            disabled={idea.trim().length < 3}
            className="mt-6 w-full"
            onClick={() => assist()}
          >
            Draft it
          </Button>
        </Dialog>
      )}
    </div>
  );
}
