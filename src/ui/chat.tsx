"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useDirect } from "@/state/direct";
import { useStudio } from "@/state/studio";
import { useUndo, type Undo } from "@/state/undo";
import type { Step } from "@/core/types";
import { Button, Dialog, Icon, IconButton, Notice, useErrorText } from "./kit";

const RAIL = "(min-width: 1360px)";
const onRail = (listener: () => void) => {
  const query = matchMedia(RAIL);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
/** Where the conversation stays in sight, beside the step. */
export const useRail = () => useSyncExternalStore(onRail, () => matchMedia(RAIL).matches, () => false);

interface ChatProps {
  /** Resolves to whether it was done. Throws what went wrong. */
  onAsk: (text: string) => Promise<boolean>;
  onStop: () => void;
  undo: Undo;
  /** Things worth asking for here. */
  ideas: readonly string[];
  disabled?: boolean;
}

/** One conversation for the whole reel. Beside the step where there is room, otherwise behind a button in its action bar. */
export function Chat(props: ChatProps) {
  const rail = useRail();
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState("");
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const errorText = useErrorText();
  async function send(text: string) {
    const wish = text.trim();
    if (wish.length < 2 || sent || props.disabled) return;
    setAsk("");
    setError("");
    setSent(wish);
    try {
      // What was asked comes back into the field if it did not work.
      if (!(await props.undo.keep(() => props.onAsk(wish)))) setAsk((now) => now || wish);
    } catch (e) {
      setError(errorText(e));
      setAsk((now) => now || wish);
    } finally {
      setSent("");
    }
  }
  const talk = <Talk {...props} {...{ ask, setAsk, sent, error }} send={(t) => void send(t)} />;
  const place = rail && typeof document !== "undefined" ? document.getElementById("chat-rail") : null;
  if (place) {
    return createPortal(
      <section aria-label="Chat" className="flex h-full flex-col p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Ask for a change</h2>
        {talk}
      </section>,
      place,
    );
  }
  return (
    <>
      <Button size="lg" className="flex-none! px-4!" onClick={() => setOpen(true)}>
        {sent ? <span className="spinner" /> : <Icon name="chat" size={20} />}
        Ask
      </Button>
      <Dialog open={open} title="Ask for a change" onClose={() => setOpen(false)}>
        <div className="flex max-h-[68dvh] min-h-60 flex-col">{talk}</div>
      </Dialog>
    </>
  );
}

function Talk({
  onStop,
  undo,
  ideas,
  disabled,
  ask,
  setAsk,
  sent,
  error,
  send,
}: ChatProps & { ask: string; setAsk: (text: string) => void; sent: string; error: string; send: (text: string) => void }) {
  const { project } = useStudio();
  const chat = project.brief?.chat ?? [];
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length, sent, error]);
  const bubble = (from: "you" | "app") =>
    `max-w-[88%] rounded-3xl px-4 py-2.5 wrap-anywhere ${from === "you" ? "self-end bg-ink text-white" : "self-start bg-mist"}`;
  return (
    <>
      <div ref={list} role="log" aria-label="Conversation" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {!chat.length && !sent && <p className="text-soft">Say what you would like different, or ask what I think.</p>}
        {chat.map((m, i) => (
          <p key={i} className={bubble(m.from)}>
            <span className="sr-only">{m.from === "you" ? "You: " : "ReelStudio: "}</span>
            {m.text}
          </p>
        ))}
        {sent && (
          <>
            <p className={bubble("you")}>{sent}</p>
            <p className={`flex items-center gap-3 ${bubble("app")}`}>
              <span className="spinner" />
              Working on it…
              <button type="button" className="min-h-11 px-2 font-semibold" onClick={onStop}>
                Stop
              </button>
            </p>
          </>
        )}
        {undo.undo && !sent && (
          <Button className="self-start text-sm" onClick={undo.undo}>
            <Icon name="flip" />
            Undo the last change
          </Button>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
      {!sent && (
        <div role="group" aria-label="Suggestions" className="mt-3 flex flex-wrap gap-2">
          {ideas.map((t) => (
            <button key={t} type="button" className="chip" disabled={disabled} onClick={() => send(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(ask);
        }}
      >
        <input
          aria-label="Ask for a change"
          placeholder="Ask for anything"
          maxLength={1000}
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
          className="field"
        />
        <IconButton label="Send" type="submit" variant="dark" disabled={!!sent || disabled || ask.trim().length < 2}>
          <Icon name="up" />
        </IconButton>
      </form>
    </>
  );
}

const IDEAS: Record<Exclude<Step, "write">, string[]> = {
  shoot: ["How should I film this one?", "Make this line easier to say"],
  cut: ["Make this shot more surprising", "What would you change?"],
  finish: ["Suggest a better cover title", "Make the post text shorter"],
};

/** The chat from Film on. */
export function DirectChat({ step, shotId, disabled }: { step: Exclude<Step, "write">; shotId?: string; disabled?: boolean }) {
  const { ai } = useStudio();
  const { ask, stop } = useDirect(step, shotId);
  const undo = useUndo();
  return ai ? <Chat onAsk={ask} onStop={stop} undo={undo} ideas={IDEAS[step]} disabled={disabled} /> : null;
}
