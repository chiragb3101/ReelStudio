"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { countWords, isFilmed, speakingSeconds } from "@/core/project";
import { STEPS, type Project, type Step } from "@/core/types";
import { useStudio } from "@/state/studio";
import { Button, Icon, useBackGuard } from "./kit";
import { Ring } from "./ring";
import { addFinished, finishedReels, milestone, play } from "./trophies";

interface Stat {
  value: number;
  unit?: string;
  label: string;
}
interface Win {
  step: Step;
  to: Step | null;
  headline: string;
  /** What the button says, when it is not simply the next step. */
  action?: string;
  detail: string;
  wins: Step[];
  stats: Stat[];
  /** The finished file, playing inside its own ring. */
  reel: { blob: Blob; watch: () => void } | null;
}

const HEADLINES: Record<Step, string> = {
  write: "Script done",
  shoot: "Filming done",
  cut: "Edit done",
  finish: "Reel finished",
};

/** Counts up to its value, which makes a plain number worth looking at. */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const began = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = requestAnimationFrame(function step(now) {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - began - 450) / 800));
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}

function ReelInRing({ blob }: { blob: Blob }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const url = URL.createObjectURL(blob);
    el.src = url;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) void el.play().catch(() => undefined);
    return () => {
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      aria-label="Your finished reel"
      className="block size-[min(12.5rem,26.5dvh)] animate-pop rounded-full bg-stage object-cover [animation-delay:500ms]"
    />
  );
}

function WinScreen({ win, next, close }: { win: Win; next: () => void; close: () => void }) {
  useBackGuard(close);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    play("win");
    return () => el?.close();
  }, []);
  const label = win.action ?? (win.to
    ? { write: "Keep going", shoot: "Film it", cut: "Cut it", finish: "Finish it" }[win.to]
    : "Watch it");
  const ring = "size-[min(17rem,36dvh)]";
  return (
    <dialog
      ref={ref}
      aria-label={win.headline}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-x-hidden bg-signal text-ink"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col px-6 pt-[max(28px,env(safe-area-inset-top))] pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="flex flex-1 flex-col items-center justify-center gap-10">
          <div className="relative grid place-items-center">
            <span aria-hidden="true" className={`ring-pulse absolute rounded-full border-2 border-ink ${ring}`} />
            <Ring done={win.wins} closing={win.step} width={8} className={ring}>
              {win.reel ? (
                <ReelInRing blob={win.reel.blob} />
              ) : (
                <span className="font-display text-6xl font-bold tabular-nums">
                  {win.wins.length}
                  <span className="text-ink/35">/4</span>
                </span>
              )}
            </Ring>
          </div>
          <div className="animate-rise text-center [animation-delay:300ms]">
            <h2 className="font-display text-4xl leading-none font-bold">{win.headline}</h2>
            {win.detail && <p className="mt-3 text-umber">{win.detail}</p>}
          </div>
          <dl className="flex w-full animate-rise justify-center [animation-delay:420ms]">
            {win.stats.map((s) => (
              <div key={s.label} className="flex flex-1 flex-col-reverse text-center">
                <dt className="mt-1 text-sm text-umber">{s.label}</dt>
                <dd className="font-display text-[28px] leading-9 font-bold tabular-nums">
                  <CountUp value={s.value} />
                  {s.unit && <span>{s.unit}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <Button autoFocus variant="dark" size="lg" className="mt-8 w-full" onClick={next}>
          {label}
        </Button>
      </div>
    </dialog>
  );
}

interface Rewards {
  /** A quick acknowledgement that does not get in the way. */
  cheer: (text: string) => void;
  /** Move on. If that completes a step for the first time on this reel, its arc closes first. */
  advance: (to: Step) => void;
  /** The app wrote and filled the whole reel: two arcs close at once. */
  reveal: () => void;
  /** The file exists: the ring closes, and there is one more reel to your name. */
  premiere: (blob: Blob, watch: () => void) => void;
}
const Context = createContext<Rewards | null>(null);
export function useRewards(): Rewards {
  const rewards = useContext(Context);
  if (!rewards) throw new Error("useRewards needs RewardsProvider");
  return rewards;
}

function Toast({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // A popover is drawn above open dialogs, so this also shows over the camera.
  useEffect(() => ref.current?.showPopover?.(), []);
  return (
    <div
      ref={ref}
      popover="manual"
      className="pointer-events-none fixed inset-0 size-full max-w-none overflow-hidden bg-transparent"
    >
      <p
        role="status"
        className="toast absolute bottom-[calc(112px+env(safe-area-inset-bottom))] left-1/2 md:bottom-12 flex w-max max-w-[92vw] animate-toast items-center gap-3 rounded-full bg-ink py-2.5 pr-6 pl-2.5 font-semibold text-white shadow-[0_8px_24px_#17150f26]"
      >
        <span className="grid size-8 place-items-center rounded-full bg-signal text-ink">
          <Icon name="check" size={17} />
        </span>
        {text}
      </p>
    </div>
  );
}

function statsFor(step: Step, project: Project, shots: number, seconds: number): Stat[] {
  const length = { value: Math.round(seconds), unit: "s", label: "long" };
  if (step === "write") {
    const lines = project.shots.map((s) => s.line).filter((l) => l.trim());
    return [
      { value: lines.length, label: lines.length === 1 ? "line" : "lines" },
      { value: lines.reduce((n, l) => n + countWords(l), 0), label: "words" },
      { value: Math.round(lines.reduce((n, l) => n + speakingSeconds(l), 0)), unit: "s", label: "to say" },
    ];
  }
  return [{ value: shots, label: shots === 1 ? "shot" : "shots" }, length];
}

/** Whether a step is really complete, not just walked past. */
function complete(step: Step, project: Project): boolean {
  const { shots, checked = [] } = project;
  const filmed = shots.filter(isFilmed);
  if (step === "write") return shots.some((s) => s.line.trim());
  if (step === "shoot") return filmed.length > 0 && filmed.length === shots.length;
  if (step === "cut") return filmed.length > 0 && filmed.every((s) => checked.includes(s.id));
  return false;
}

export function RewardsProvider({ children }: { children: ReactNode }) {
  const { peek, peekTimeline, update, setStep } = useStudio();
  const [win, setWin] = useState<Win | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const cheer = useCallback((text: string) => {
    play("pop");
    setToast((t) => ({ id: (t?.id ?? 0) + 1, text }));
  }, []);

  const award = useCallback(
    (step: Step, to: Step | null, reel: Win["reel"] = null, words: Partial<Win> = {}) => {
      const project = peek();
      // A finished file means every step behind it is settled, whichever way it got there.
      const wins = STEPS.filter((s) => step === "finish" || s === step || project.wins?.includes(s));
      const timeline = peekTimeline();
      const stats = statsFor(step, project, timeline.segments.length, timeline.seconds);
      let detail = "";
      if (step === "finish") {
        const before = finishedReels().length;
        const count = addFinished(project.id);
        const { from } = milestone(count);
        detail =
          count === 1 ? "Your first one." : from === count && count > before ? `Milestone reached: ${count} reels.` : "Ready to post.";
        stats.push({ value: count, label: count === 1 ? "reel made" : "reels made" });
      }
      update({ wins });
      setToast(null);
      setWin({ step, to, wins, stats, detail, reel, headline: HEADLINES[step], ...words });
    },
    [peek, peekTimeline, update],
  );

  const value = useMemo<Rewards>(
    () => ({
      cheer,
      advance: (to) => {
        const project = peek();
        const { step, wins } = project;
        if (complete(step, project) && !wins?.includes(step) && STEPS.indexOf(to) > STEPS.indexOf(step)) award(step, to);
        else setStep(to);
      },
      reveal: () => {
        update((p) => ({ wins: [...(p.wins ?? []).filter((s) => s !== "write"), "write"] }));
        award("shoot", "cut", null, { headline: "First cut ready", action: "Watch it" });
      },
      premiere: (blob, watch) => {
        if (peek().wins?.includes("finish")) cheer("New version ready");
        else award("finish", null, { blob, watch });
      },
    }),
    [cheer, award, peek, setStep, update],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {toast && <Toast key={toast.id} text={toast.text} />}
      {win && (
        <WinScreen
          win={win}
          close={() => setWin(null)}
          next={() => {
            setWin(null);
            if (win.to) setStep(win.to);
            win.reel?.watch();
          }}
        />
      )}
    </Context.Provider>
  );
}
