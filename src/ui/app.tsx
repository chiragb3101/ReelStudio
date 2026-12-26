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
import { Button, Dialog, Icon, IconButton, Notice, useErrorText } from "./kit";

function Reels({ close }: { close: () => void }) {
  const { listProjects, deleteProject, startProject, openProject, project } = useStudio();
  const [list, setList] = useState<Project[]>();
  const [deleting, setDeleting] = useState<Project>();
  const [error, setError] = useState("");
  const errorText = useErrorText();
  useEffect(() => {
    void listProjects()
      .then(setList)
      .catch((e) => setError(errorText(e)));
  }, [listProjects, errorText]);
  return (
    <Dialog open title={deleting ? "Delete reel?" : "Reels on this device"} onClose={close}>
      {error && <Notice tone="error">{error}</Notice>}
      {deleting ? (
        <>
          <p className="wrap-anywhere">
            “{projectTitle(deleting)}” and its footage will be deleted from this device.
          </p>
          <div className="mt-5 flex justify-end gap-3">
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
          <Button
            variant="primary"
            onClick={() => {
              startProject();
              close();
            }}
          >
            <Icon name="plus" />
            New reel
          </Button>
          {!list?.length && (
            <p className="mt-4 text-soft">
              {list ? "Your saved reels will appear here." : "Loading…"}
            </p>
          )}
          <ul className="mt-4 divide-y divide-rule">
            {list?.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <button
                  className="flex-1 py-3 text-left font-bold wrap-anywhere"
                  onClick={async () => {
                    try {
                      await openProject(p.id);
                      close();
                    } catch (e) {
                      setError(errorText(e));
                    }
                  }}
                >
                  {projectTitle(p)}
                  <span className="block text-sm font-normal text-soft">
                    {p.id === project.id ? "Open · " : ""}
                    {new Date(p.updatedAt).toLocaleDateString()}
                  </span>
                </button>
                <IconButton label={`Delete ${projectTitle(p)}`} onClick={() => setDeleting(p)}>
                  <Icon name="trash" />
                </IconButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}

export function App() {
  const { project, ready, saveState, setStep, timeline, update } = useStudio();
  const { step, id, shots } = project;
  const [menu, setMenu] = useState<"reels" | "steps">();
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
    else if (history.state?.reelStep !== step)
      history.pushState({ reelStep: step }, "", location.href);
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
      setMenu(undefined);
      setLocked(undefined);
      setStep(next === "write" || (next === "shoot" ? canShoot : canCut) ? next : "write");
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [canShoot, canCut, setStep]);
  if (!ready)
    return (
      <div role="status" className="grid min-h-dvh place-items-center">
        Opening ReelStudio…
      </div>
    );
  const StepView = { write: WriteStep, shoot: ShootStep, cut: CutStep, finish: FinishStep }[step];
  const lockReason = (s: Step) =>
    s === "shoot" && !canShoot
      ? "Write a line or choose “I already have a video” to start shooting."
      : (s === "cut" || s === "finish") && !canCut
        ? "Add a clip or text card in Shoot first."
        : "";
  const steps = STEPS.map((s, i) => {
    const reason = lockReason(s);
    return (
      <button
        key={s}
        aria-current={step === s ? "step" : undefined}
        onClick={() => {
          setMenu(undefined);
          setLocked(reason ? s : undefined);
          if (reason) window.scrollTo(0, 0);
          else if (s === "shoot" && step === "write")
            update({
              step: s,
              shots: shots.filter((shot) => shot.line.trim() || shot.clipId || shot.direction),
            });
          else if (step !== s) setStep(s);
        }}
        className="flex min-h-12 items-center gap-2 border-b-4 border-transparent px-4 pt-1 text-sm font-bold text-soft capitalize hover:bg-paper aria-[current=step]:border-signal aria-[current=step]:text-ink"
      >
        <span className="font-mono text-xs font-medium">0{i + 1}</span>
        {s}
      </button>
    );
  });
  return (
    <>
      <header className="border-b border-rule bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-1 px-4 lg:px-10">
          <div className="flex items-center gap-2 font-display text-2xl leading-none font-bold tracking-tight md:text-[28px]">
            <svg aria-hidden="true" className="size-7 md:size-8" viewBox="0 0 32 32">
              <rect width="32" height="32" rx="5" fill="#ffdc32" />
              <path
                fill="currentColor"
                d="M4 6h8l-4 7H0zm12 0h8l-4 7h-8zm12 0h4v7h-8zM4 16h24v10H4z"
              />
            </svg>
            ReelStudio
          </div>
          <nav aria-label="Steps" className="hidden h-full md:flex">
            {steps}
          </nav>
          <button
            aria-label="Choose step"
            className="flex min-h-11 items-center gap-1 text-sm font-bold capitalize md:hidden"
            onClick={() => setMenu("steps")}
          >
            <span className="font-mono text-xs">{STEPS.indexOf(step) + 1}/4</span> {step}
            <Icon name="down" size={15} />
          </button>
          <div className="flex items-center gap-3">
            <span role="status" className="flex items-center gap-1 text-xs text-soft">
              {saveState === "saved" ? (
                <>
                  <Icon name="check" size={15} />
                  <span className="max-lg:sr-only">Saved on this device</span>
                </>
              ) : saveState === "saving" ? (
                <span className="spinner" aria-label="Saving" role="img" />
              ) : null}
            </span>
            <Button
              variant="quiet"
              className="px-1 md:px-3"
              onClick={() => {
                setLocked(undefined);
                setMenu("reels");
              }}
            >
              <Icon name="reels" />
              <span className="max-[365px]:sr-only">Reels</span>
            </Button>
          </div>
        </div>
      </header>
      <main ref={main} className="mx-auto max-w-[1184px] px-4 pt-5 md:px-8 md:py-8">
        {warning && <Notice tone="error">{warning}</Notice>}
        {saveState === "failed" && <Notice tone="error">Couldn’t save. Keep this tab open.</Notice>}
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
        <StepView key={id} />
      </main>
      {menu === "steps" && (
        <Dialog open title="Steps" onClose={() => setMenu(undefined)}>
          <nav className="grid">{steps}</nav>
        </Dialog>
      )}
      {menu === "reels" && <Reels close={() => setMenu(undefined)} />}
    </>
  );
}
