"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, type ListenProgress } from "@/core/listen";
import { newShot } from "@/core/project";
import type { Clip, Shot } from "@/core/types";
import { useStudio } from "@/state/studio";
import {
  ActionBar,
  Button,
  Dialog,
  Icon,
  Notice,
  Poster,
  StepHead,
  Tab,
  timecode,
  useErrorText,
} from "./kit";
import { Camera } from "./camera";

const accept = "video/*,.mov,.mp4,.webm,.m4v";

function Replay({ clip, shot }: { clip: Clip; shot: Shot }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const url = URL.createObjectURL(clip.blob);
    video.src = url;
    video.currentTime = shot.trimStart;
    void video.play().catch(() => undefined);
    return () => {
      video.pause();
      URL.revokeObjectURL(url);
    };
  }, [clip, shot.trimStart]);
  return (
    <video
      ref={ref}
      controls
      playsInline
      className="max-h-[65dvh] w-full bg-stage"
      onTimeUpdate={(e) => {
        if (e.currentTarget.currentTime >= shot.trimEnd) {
          e.currentTarget.pause();
          e.currentTarget.currentTime = shot.trimStart;
        }
      }}
    />
  );
}
function OneTake({ disabled, onBusy }: { disabled: boolean; onBusy: (busy: boolean) => void }) {
  const { project, update, attachOneTake } = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const errorText = useErrorText();
  useEffect(() => () => controller.current?.abort(), []);
  async function add(file: File) {
    if (
      project.shots.some((s) => s.clipId || s.card) &&
      !window.confirm("Replace clips and text cards on lines that match this video?")
    )
      return;
    const cancel = new AbortController();
    controller.current = cancel;
    onBusy(true);
    setProgress("Opening video…");
    setResult("");
    setError("");
    function report(p: ListenProgress) {
      setProgress(
        p.phase === "download"
          ? `Downloading speech model · ${Math.round(p.fraction * 100)}%`
          : "Listening for your lines…",
      );
    }
    try {
      const count = await attachOneTake(file, file.name, false, cancel.signal, report);
      setResult(
        count
          ? `Found ${count} of ${project.shots.filter((s) => s.line.trim()).length} lines.`
          : "No matching lines found. Added the video as one shot.",
      );
    } catch (e) {
      if (!cancel.signal.aborted) setError(errorText(e));
    } finally {
      setProgress("");
      onBusy(false);
    }
  }
  return (
    <section className="mt-4 border-t border-rule pt-3 md:grid md:grid-cols-[1fr_auto] md:items-center md:gap-x-4 [&>[role=alert]]:col-span-full">
      <h2 className="text-lg font-bold">Filmed it in one take?</h2>
      <p className="mt-1 mb-3 text-sm text-soft md:mb-0">
        Match a video to your lines. First use downloads a speech model.
      </p>
      <div className="flex flex-wrap items-center gap-3 md:col-start-2 md:row-span-2 md:row-start-1">
        <label className="flex items-center gap-2 text-sm font-semibold">
          Language
          <select
            disabled={!!progress}
            className="min-h-11 rounded-sm border border-rule bg-white px-2 text-base"
            value={project.language}
            onChange={(e) => update({ language: e.target.value })}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <input
          ref={input}
          hidden
          type="file"
          accept={accept}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void add(file);
            e.target.value = "";
          }}
        />
        {progress ? (
          <Button onClick={() => controller.current?.abort()}>Cancel</Button>
        ) : (
          <Button disabled={disabled} onClick={() => input.current?.click()}>
            <Icon name="upload" />
            Upload one take
          </Button>
        )}
      </div>
      <div role="status" className="col-span-full mt-2 text-sm empty:mt-0">
        {progress || result}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </section>
  );
}

export function ShootStep() {
  const { project, clips, timeline, update, updateShot, attachClip, removeClip, setStep } =
    useStudio();
  const list = project.shots;
  const [activeId, select] = useState(
    () => list.find((s) => !s.line && !s.clipId)?.id ?? list.find((s) => !s.clipId && !s.card)?.id,
  );
  const active = list.find((s) => s.id === activeId) ?? list[0];
  const [camera, setCamera] = useState(false);
  const [replay, setReplay] = useState(false);
  const [drag, setDrag] = useState("");
  const [jobs, setJobs] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [listening, setListening] = useState(false);
  const queue = useRef(Promise.resolve());
  const input = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const errorText = useErrorText();
  const preview = active?.clipId ? clips.get(active.clipId) : undefined;

  function advance(from: Shot) {
    const i = list.indexOf(from);
    const after = [...list.slice(i + 1), ...list.slice(0, i)].find(
      (s) => !s.clipId && !s.card && jobs[s.id] !== "busy",
    );
    if (after) {
      select(after.id);
      if (!camera) document.getElementById("shot-" + after.id)?.focus();
    } else {
      setCamera(false);
      setNote(camera ? "" : "Choose Cut to leave this shot out.");
    }
  }
  function pick(s: Shot) {
    target.current = s.id;
    select(s.id);
    input.current?.click();
  }
  async function add(s: Shot, file: Blob, name: string, recorded: boolean) {
    setJobs((j) => ({ ...j, [s.id]: "busy" }));
    try {
      // The store removes unreferenced clips after each attachment. Finish linking
      // this clip before another save can trigger that cleanup.
      const pending = queue.current.then(() => attachClip(s.id, file, name, recorded));
      queue.current = pending.catch(() => undefined);
      await pending;
      setJobs((j) => ({ ...j, [s.id]: "" }));
      return true;
    } catch (e) {
      setJobs((j) => ({ ...j, [s.id]: errorText(e) }));
      if (recorded) throw e;
      return false;
    }
  }
  function upload(id: string, files: File[]) {
    const first = list.find((s) => s.id === id);
    if (listening || !first || !files.length || jobs[id] === "busy") return;
    const i = list.indexOf(first);
    const targets = [
      first,
      ...[...list.slice(i + 1), ...list.slice(0, i)].filter(
        (s) => s.id !== first.id && !s.clipId && !s.card && jobs[s.id] !== "busy",
      ),
    ];
    const extra = files.slice(targets.length).map(() => newShot());
    if (extra.length) update({ shots: [...project.shots, ...extra] });
    targets.push(...extra);
    select(id);
    setNote("");
    files.forEach((file, index) => void add(targets[index], file, file.name, false));
  }
  return (
    <>
      <StepHead title="Shoot">Record each line or drop in your videos.</StepHead>
      <input
        hidden
        type="file"
        multiple
        accept={accept}
        ref={input}
        onChange={(e) => {
          upload(target.current, Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-lg font-bold">Shot list</h2>
            <span className="font-mono text-sm text-soft">
              {timeline.segments.length} / {list.length} ready
            </span>
          </div>
          <ol
            inert={listening}
            className="divide-y divide-rule rounded-sm border border-rule bg-white"
          >
            {list.map((s, i) => {
              const clip = s.clipId ? clips.get(s.clipId) : undefined;
              const busy = jobs[s.id] === "busy";
              const card = s.card && !!s.line.trim();
              return (
                <li
                  key={s.id}
                  className={`py-3 pr-3 md:pr-4 ${drag === s.id ? "ring-4 ring-signal" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(s.id);
                  }}
                  onDragLeave={() => setDrag("")}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag("");
                    upload(s.id, Array.from(e.dataTransfer.files));
                  }}
                  onFocus={() => select(s.id)}
                >
                  <div className="flex items-start gap-2 md:gap-4">
                    <Tab n={i + 1} active={s.id === active?.id} />
                    <div className="min-w-0 flex-1">
                      <button
                        id={"shot-" + s.id}
                        onClick={() => select(s.id)}
                        className="relative flex min-h-11 w-full items-start gap-3 text-left md:pr-14"
                      >
                        <span className="flex-1 py-1 text-lg leading-snug font-semibold wrap-anywhere">
                          {s.line || clip?.name || "Add your video"}
                          {s.direction && (
                            <span className="mt-1 block text-sm font-normal text-soft">
                              {s.direction}
                            </span>
                          )}
                        </span>
                        <span
                          className={`grid h-16 w-11 shrink-0 place-items-center overflow-hidden rounded-[4px] md:absolute md:top-3 md:right-0 ${card ? "bg-signal font-display text-xl" : "border border-dashed border-rule bg-paper text-soft"}`}
                        >
                          {clip ? <Poster clip={clip} /> : card ? "T" : <Icon name="camera" />}
                        </span>
                      </button>
                      <div aria-live="polite">
                        {busy ? (
                          <div className="flex min-h-11 items-center gap-2 text-sm">
                            <span className="spinner" />
                            Preparing video…
                          </div>
                        ) : (
                          <>
                            {jobs[s.id] && <Notice tone="error">{jobs[s.id]}</Notice>}
                            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 md:mt-0 md:mr-14">
                              {clip && (
                                <Button
                                  onClick={() => {
                                    select(s.id);
                                    setReplay(true);
                                  }}
                                >
                                  <Icon name="play" />
                                  Replay
                                </Button>
                              )}
                              {!card && (
                                <>
                                  <Button
                                    variant={
                                      s.line && !clip && active.id === s.id
                                        ? "primary"
                                        : "secondary"
                                    }
                                    className="px-3"
                                    onClick={() => {
                                      select(s.id);
                                      setCamera(true);
                                    }}
                                  >
                                    <Icon name="camera" />
                                    {clip ? "Retake" : "Record"}
                                  </Button>
                                  <Button
                                    variant={!s.line && !clip ? "primary" : "secondary"}
                                    className="px-3"
                                    onClick={() => pick(s)}
                                  >
                                    <Icon name="upload" />
                                    Upload
                                  </Button>
                                </>
                              )}
                              {clip ? (
                                <Button
                                  variant="quiet"
                                  className="px-2 text-rec"
                                  onClick={() => {
                                    if (window.confirm("Remove this clip?")) removeClip(s.id);
                                  }}
                                >
                                  Remove
                                </Button>
                              ) : (
                                <>
                                  {s.line.trim() && (
                                    <Button
                                      variant="quiet"
                                      className="px-1 text-soft"
                                      onClick={() => updateShot(s.id, { card: !s.card })}
                                    >
                                      {card ? "Remove text card" : "Show as text card instead"}
                                    </Button>
                                  )}
                                  {!card && list.length > 1 && (
                                    <Button
                                      variant="quiet"
                                      className="ml-auto px-2 text-soft"
                                      onClick={() => advance(s)}
                                    >
                                      Skip
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <div role="status" className="text-sm text-soft">
            {note}
          </div>
          <p className="mt-3 text-sm text-soft">
            Choose several videos to fill empty shots in order. Shots without a clip or text card
            are left out.
          </p>
          <OneTake onBusy={setListening} disabled={Object.values(jobs).includes("busy")} />
          <ActionBar>
            <Button variant="quiet" onClick={() => setStep("write")}>
              <Icon name="back" />
              Write
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!timeline.frames}
              onClick={() => setStep("cut")}
            >
              Cut <Icon name="arrow" />
            </Button>
          </ActionBar>
        </div>
        {active && (
          <aside inert={listening} className="sticky top-6 hidden lg:block">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg font-bold">
                Shot {String(list.indexOf(active) + 1).padStart(2, "0")}
              </h2>
              <span className="font-mono text-sm text-soft">
                {timecode(timeline.seconds)} total
              </span>
            </div>
            <div
              className={`grid aspect-9/16 place-items-center overflow-hidden rounded-sm ${preview ? "bg-stage" : active.card ? "bg-signal" : "border border-dashed border-soft"}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                upload(active.id, Array.from(e.dataTransfer.files));
              }}
            >
              {preview ? (
                <button
                  className="relative size-full"
                  aria-label="Play selected shot"
                  onClick={() => setReplay(true)}
                >
                  <Poster clip={preview} />
                  <span className="absolute inset-0 m-auto grid size-14 place-items-center rounded-full bg-white">
                    <Icon name="play" size={24} />
                  </span>
                </button>
              ) : active.card ? (
                <p className="p-6 text-center font-display text-4xl leading-tight font-bold wrap-anywhere">
                  {active.line}
                </p>
              ) : (
                <button
                  disabled={jobs[active.id] === "busy"}
                  className="grid size-full place-content-center justify-items-center gap-3 text-soft hover:bg-white"
                  onClick={() => pick(active)}
                >
                  <Icon name="upload" size={30} />
                  Drop videos here
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
      {replay && preview && (
        <Dialog open title="Replay" onClose={() => setReplay(false)}>
          <Replay shot={active} clip={preview} />
        </Dialog>
      )}
      {camera && active && (
        <Camera
          shot={active}
          n={list.indexOf(active) + 1}
          close={() => setCamera(false)}
          upload={() => {
            setCamera(false);
            pick(active);
          }}
          useTake={async (file) => {
            if (await add(active, file, `Take ${list.indexOf(active) + 1}`, true)) advance(active);
          }}
        />
      )}
    </>
  );
}
