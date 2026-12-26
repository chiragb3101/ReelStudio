"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { exportProblem } from "@/core/export";
import { projectTitle } from "@/core/project";
import { STEPS, type Project, type Step } from "@/core/types";
import { useStudio } from "@/state/studio";
import { CutStep } from "./cut";
import { FinishStep } from "./finish";
import { ShootStep } from "./shoot";
import { WriteStep } from "./write";
import { Button, Dialog, guardBack, Icon, IconButton, Notice, Toggle, useErrorText } from "./kit";
import { RewardsProvider, useRewards } from "./rewards";
import { Logo, Ring } from "./ring";
import { finishedReels, milestone, play, setSound, soundOn } from "./trophies";

const NAMES: Record<Step, string> = { write: "Write", shoot: "Film", cut: "Cut", finish: "Finish" };

function Reels({ close }: { close: () => void }) {
  const { listProjects, deleteProject, startProject, openProject, project } = useStudio();
  const [list, setList] = useState<Project[]>();
  const [deleting, setDeleting] = useState<Project>();
  const [error, setError] = useState("");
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
          <div className="rounded-3xl bg-signal p-5">
            <p className="flex items-baseline gap-2.5">
              <span className="font-display text-6xl leading-none font-black tabular-nums">{count}</span>
              <span className="font-display text-xl font-bold">{count === 1 ? "reel finished" : "reels finished"}</span>
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink/15">
              <div
                className="h-full rounded-full bg-ink"
                style={{ width: `${(count / next) * 100}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-umber">
              {next - count} more to reach {next}
            </p>
          </div>
          <Button
            variant="dark"
            size="lg"
            className="mt-4 mb-2 w-full"
            onClick={() => void startProject().then(close)}
          >
            <Icon name="plus" />
            New reel
          </Button>
          {!list?.length && !error && (
            <p className="mt-4 text-center text-soft">
              {list ? "Your saved reels will appear here." : "Loading…"}
            </p>
          )}
          <ul className="mt-3 grid gap-2">
            {list?.map((p) => (
              <li key={p.id} className="flex items-center gap-1 rounded-3xl bg-mist pr-1">
                <button
                  className="min-w-0 flex-1 rounded-3xl py-3 pl-4 text-left"
                  onClick={async () => {
                    try {
                      await openProject(p.id);
                      close();
                    } catch (e) {
                      setError(errorText(e));
                    }
                  }}
                >
                  <span className="line-clamp-2 leading-snug font-semibold wrap-anywhere">{projectTitle(p)}</span>
                  <span className="mt-1.5 flex items-center gap-1 text-sm text-soft">
                    <Ring done={p.wins ?? []} width={16} className="size-5 text-ink" />
                    <span className="ml-1.5">
                      {p.id === project.id ? "Open now" : new Date(p.updatedAt).toLocaleDateString()}
                    </span>
                  </span>
                </button>
                <IconButton label={`Delete ${projectTitle(p)}`} onClick={() => setDeleting(p)}>
                  <Icon name="trash" />
                </IconButton>
              </li>
            ))}
          </ul>
          <div className="mt-3">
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
  const { project, ready, saveState, setStep, timeline, update, importing, notice, dismissNotice } = useStudio();
  const wins = project.wins ?? [];
  const { step, id, shots } = project;
  const [menu, setMenu] = useState<"reels">();
  const [warning, setWarning] = useState<string | null>(null);
  const [locked, setLocked] = useState<Step>();
  const main = useRef<HTMLElement>(null);
  const lastId = useRef<string>(null);
  const canShoot = shots.some((s) => s.line.trim() || s.clipId);
  const canCut = timeline.frames > 0;
  useEffect(() => {
    void exportProblem().then(setWarning);
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (lastId.current !== id) history.replaceState({ reelStep: step }, "", location.href);
    else if (history.state?.reelStep !== step) {
      // Whatever held Back on the last step has closed; its entry becomes this step's.
      if (history.state?.guard) history.replaceState({ reelStep: step }, "", location.href);
      else history.pushState({ reelStep: step }, "", location.href);
    }
    if (lastId.current) {
      const title = main.current?.querySelector("h1");
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    }
    lastId.current = id;
    window.scrollTo(0, 0);
  }, [ready, id, step]);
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
        <div className="mx-auto flex h-17 max-w-[1080px] items-center gap-2.5 px-4 md:h-20 md:gap-8">
          <span className="flex items-center gap-2.5 font-display text-xl max-[379px]:sr-only font-black tracking-tight">
            <Logo />
            <span className="max-md:sr-only">ReelStudio</span>
          </span>
          <nav aria-label="Steps" className="flex-1 md:mx-auto md:max-w-xl">
            <ol className="flex items-start">
              {STEPS.map((s, i) => {
                const current = step === s;
                const won = wins.includes(s);
                return (
                  <Fragment key={s}>
                    {i > 0 && (
                      <li
                        aria-hidden="true"
                        className={`mt-[18px] h-1 min-w-1 flex-1 rounded-full transition-colors duration-500 ${wins.includes(STEPS[i - 1]) ? "bg-ink" : "bg-ink/20"}`}
                      />
                    )}
                    <li>
                      <button
                        type="button"
                        aria-current={current ? "step" : undefined}
                        onClick={() => go(s)}
                        className="grid min-h-12 w-13 content-start justify-items-center gap-0.5 rounded-2xl pt-1.5"
                      >
                        <span
                          aria-hidden="true"
                          className={`grid size-7 place-items-center rounded-full font-display text-sm font-extrabold ${
                            won ? "bg-ink text-signal" : current ? "bg-white" : "bg-ink/10 text-umber"
                          } ${current ? "ring-3 ring-white" : ""}`}
                        >
                          {won ? <Icon name="check" size={15} /> : i + 1}
                        </span>
                        <span className={`text-xs ${current ? "font-extrabold" : "font-medium text-umber"}`}>{NAMES[s]}</span>
                        {won && <span className="sr-only">, done</span>}
                      </button>
                    </li>
                  </Fragment>
                );
              })}
            </ol>
          </nav>
          <span role="status" className="flex items-center text-sm text-umber max-md:sr-only">
            {saveState === "saved" ? "Saved on this device" : saveState === "saving" ? "Saving…" : null}
          </span>
          <IconButton
            label="My reels"
            variant="dark"
            className="md:ml-0"
            onClick={() => {
              setLocked(undefined);
              setMenu("reels");
            }}
          >
            <Icon name="film" size={20} />
          </IconButton>
        </div>
      </header>
      <main ref={main} className="mx-auto flex w-full max-w-[1080px] grow flex-col pt-1 md:px-4 md:pt-6 md:pb-10">
        <div className="px-4 empty:hidden md:px-0">
          {warning && <Notice tone="error">{warning}</Notice>}
          {saveState === "failed" && <Notice tone="error">Couldn’t save. Keep this tab open.</Notice>}
          {notice && (
            <div className="rounded-3xl bg-white p-1 [&>div]:my-0">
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
            </div>
          )}
          {locked && lockReason(locked) && (
            <div className="rounded-3xl bg-white p-1 [&>div]:my-0">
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
            </div>
          )}
        </div>
        <StepView key={id} />
      </main>
      {menu === "reels" && <Reels close={() => setMenu(undefined)} />}
    </div>
  );
}
