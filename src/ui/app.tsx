"use client";

import { useEffect, useRef, useState } from "react";
import { exportProblem } from "@/core/export";
import { projectTitle } from "@/core/project";
import { STEPS, type Project, type Step } from "@/core/types";
import { useStudio } from "@/state/studio";
import { CutStep } from "./cut";
import { FinishStep } from "./finish";
import { ShootStep } from "./shoot";
import { WriteStep } from "./write";
import { Button, Dialog, guardBack, Icon, IconButton, Notice, Row, Toggle, useErrorText } from "./kit";
import { PlanSheet } from "./plan-sheet";
import { RewardsProvider, useRewards } from "./rewards";
import { Logo, Ring } from "./ring";
import { finishedReels, milestone, play, setSound, soundOn } from "./trophies";

const NAMES: Record<Step, string> = { write: "Write", shoot: "Film", cut: "Cut", finish: "Finish" };

function Reels({ close }: { close: () => void }) {
  const { listProjects, deleteProject, startProject, openProject, project } = useStudio();
  const [list, setList] = useState<Project[]>();
  const [deleting, setDeleting] = useState<Project>();
  const [error, setError] = useState("");
  const [planning, setPlanning] = useState(false);
  const [sound, toggleSound] = useState(soundOn);
  const errorText = useErrorText();
  const count = finishedReels().length;
  const { next } = milestone(count);
  useEffect(() => {
    void listProjects()
      .then(setList)
      .catch(() => {
        setList([]);
        setError("This browser won’t let us keep reels on this device. Private browsing can cause that.");
      });
  }, [listProjects]);
  return (
    <Dialog open title={deleting ? "Delete reel?" : "My reels"} onClose={close}>
      {error && <Notice tone="error">{error}</Notice>}
      {deleting ? (
        <>
          <p className="wrap-anywhere">
            “{projectTitle(deleting)}” and its footage will be deleted from this device.
          </p>
          <div className="mt-5 flex gap-3 *:flex-1">
            <Button onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await deleteProject(deleting.id);
                  setList(list?.filter((p) => p.id !== deleting.id));
                  setDeleting(undefined);
                } catch (e) {
                  setError(errorText(e));
                }
              }}
            >
              Delete reel
            </Button>
          </div>
        </>
      ) : (
        <>
          {count > 0 && (
            <p className="-mt-2 mb-4 text-soft">
              {count} finished. {next - count} more to reach {next}.
            </p>
          )}
          <Button variant="primary" size="lg" className="mb-2 w-full" onClick={() => void startProject().then(close)}>
            New reel
          </Button>
          {!list?.length && !error && (
            <p className="mt-4 text-center text-soft">
              {list ? "Your saved reels will appear here." : "Loading…"}
            </p>
          )}
          <ul className="mt-2 divide-y divide-rule">
            {list?.map((p) => (
              <li key={p.id} className="flex items-center">
                <button
                  className="flex min-w-0 flex-1 items-center gap-4 rounded-2xl py-3 text-left"
                  onClick={async () => {
                    try {
                      await openProject(p.id);
                      close();
                    } catch (e) {
                      setError(errorText(e));
                    }
                  }}
                >
                  <Ring done={p.wins ?? []} width={14} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{projectTitle(p)}</span>
                    <span className="block text-sm text-soft">
                      {p.id === project.id ? "Open now" : new Date(p.updatedAt).toLocaleDateString()}
                    </span>
                  </span>
                </button>
                <IconButton className="-mr-3 text-soft" label={`Delete ${projectTitle(p)}`} onClick={() => setDeleting(p)}>
                  <Icon name="trash" />
                </IconButton>
              </li>
            ))}
          </ul>
          <div className="mt-2 border-t border-rule pt-3">
            <Row icon="spark" label="Your own AI plan" detail="Claude or ChatGPT" onClick={() => setPlanning(true)} />
            {planning && <PlanSheet close={() => setPlanning(false)} />}
            <Toggle
              label="Sounds"
              checked={sound}
              onChange={(on) => {
                setSound(on);
                toggleSound(on);
                play("pop");
              }}
            />
          </div>
        </>
      )}
    </Dialog>
  );
}

export function App() {
  return (
    <RewardsProvider>
      <Shell />
    </RewardsProvider>
  );
}

function Shell() {
  const { advance } = useRewards();
  const { project, session, ready, saveState, setStep, timeline, update, importing, notice, dismissNotice } = useStudio();
  const wins = project.wins ?? [];
  const { step, shots } = project;
  const [menu, setMenu] = useState<"reels">();
  const [warning, setWarning] = useState<string | null>(null);
  const [locked, setLocked] = useState<Step>();
  const main = useRef<HTMLElement>(null);
  const lastSession = useRef<number>(null);
  const canShoot = shots.some((s) => s.line.trim() || s.clipId);
  const canCut = timeline.frames > 0;
  useEffect(() => {
    void exportProblem().then(setWarning);
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (lastSession.current !== session) history.replaceState({ reelStep: step }, "", location.href);
    else if (history.state?.reelStep !== step) {
      // Whatever held Back on the last step has closed; its entry becomes this step's.
      if (history.state?.guard) history.replaceState({ reelStep: step }, "", location.href);
      else history.pushState({ reelStep: step }, "", location.href);
    }
    if (lastSession.current !== null) {
      const title = main.current?.querySelector("h1");
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    }
    lastSession.current = session;
    window.scrollTo(0, 0);
  }, [ready, session, step]);
  useEffect(() => {
    function back(e: PopStateEvent) {
      const next: Step = e.state?.reelStep;
      if (!STEPS.includes(next)) return;
      if (guardBack()) {
        // Something was open on top: Back dealt with that, so stay on this step.
        if (next !== step) history.pushState({ reelStep: step }, "", location.href);
        return;
      }
      if (next === step) {
        // Only used up the entry of something already closed. Go where Back was meant to.
        if (!e.state.guard) history.back();
        return;
      }
      setLocked(undefined);
      setStep(next === "write" || (next === "shoot" ? canShoot : canCut) ? next : "write");
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [canShoot, canCut, setStep, step]);
  if (!ready)
    return (
      <div role="status" className="grid min-h-dvh place-content-center justify-items-center gap-3 font-display text-lg">
        <Logo large />
        Opening ReelStudio…
      </div>
    );
  const StepView = { write: WriteStep, shoot: ShootStep, cut: CutStep, finish: FinishStep }[step];
  const lockReason = (s: Step) => {
    if (importing && s !== step) return "Still preparing your video. One moment.";
    if (s === "shoot" && !canShoot) return "Write a line first, or choose “I have a video”.";
    if ((s === "cut" || s === "finish") && !canCut) return "Add a clip or text card first.";
    return "";
  };
  function go(s: Step) {
    const reason = lockReason(s);
    setLocked(reason ? s : undefined);
    if (reason) {
      window.scrollTo(0, 0);
      return;
    }
    if (step === s) return;
    if (step === "write")
      update({ shots: shots.filter((shot) => shot.line.trim() || shot.clipId || shot.direction) });
    advance(s);
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-lg items-center gap-4 pr-3 pl-6 md:h-20 md:max-w-4xl md:gap-10 md:px-6">
          <span className="max-md:sr-only">
            <Logo />
            <span className="sr-only">ReelStudio</span>
          </span>
          <nav aria-label="Steps" className="flex-1 md:mx-auto md:max-w-md">
            <ol className="flex gap-2">
              {STEPS.map((s) => (
                <li key={s} className="flex-1">
                  <button
                    type="button"
                    aria-current={step === s ? "step" : undefined}
                    onClick={() => go(s)}
                    className={`block min-h-11 w-full text-left text-sm ${step === s ? "font-semibold" : "text-soft"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mb-2 block h-1 rounded-full transition-colors duration-500 ${wins.includes(s) ? "bg-ink" : step === s ? "bg-signal" : "bg-rule"}`}
                    />
                    {NAMES[s]}
                    {wins.includes(s) && <span className="sr-only">, done</span>}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <span role="status" className="sr-only">
            {saveState === "saved" ? "Saved on this device" : saveState === "saving" ? "Saving…" : null}
          </span>
          <IconButton
            label="My reels"
            onClick={() => {
              setLocked(undefined);
              setMenu("reels");
            }}
          >
            <Icon name="film" size={22} />
          </IconButton>
        </div>
      </header>
      <main ref={main} className="flex w-full grow flex-col pt-4 md:pt-8 md:pb-12">
        <div className="mx-auto w-full max-w-lg px-6 empty:hidden">
          {warning && <Notice tone="error">{warning}</Notice>}
          {saveState === "failed" && <Notice tone="error">Couldn’t save. Keep this tab open.</Notice>}
          {notice && (
              <Notice
                tone="info"
                action={
                  <IconButton label="Dismiss" onClick={dismissNotice}>
                    <Icon name="close" />
                  </IconButton>
                }
              >
                {notice}
              </Notice>
          )}
          {locked && lockReason(locked) && (
              <Notice
                tone="info"
                action={
                  <IconButton label="Dismiss" onClick={() => setLocked(undefined)}>
                    <Icon name="close" />
                  </IconButton>
                }
              >
                {lockReason(locked)}
              </Notice>
          )}
        </div>
        <StepView key={session} />
      </main>
      {menu === "reels" && <Reels close={() => setMenu(undefined)} />}
    </div>
  );
}
