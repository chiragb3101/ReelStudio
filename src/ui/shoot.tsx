"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, type ListenProgress } from "@/core/listen";
import { isFilmed, newShot } from "@/core/project";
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
  useErrorText,
} from "./kit";
import { Camera } from "./camera";
import { useRewards } from "./rewards";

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
      className="max-h-[65dvh] w-full rounded-3xl bg-stage"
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
  const { cheer } = useRewards();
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
      if (count) cheer(count === 1 ? "Found 1 of your lines" : `Found ${count} of your lines`);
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
    <details className="group mt-4 rounded-3xl bg-mist" open={progress || result || error ? true : undefined}>
      <summary className="flex min-h-13 list-none items-center justify-between rounded-3xl px-5 font-display text-base font-bold [&::-webkit-details-marker]:hidden">
        Filmed it all in one take?
        <Icon name="down" className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-5">
      <p className="mb-3 text-sm text-soft">
        We’ll listen for your lines and cut the video up. The first time downloads about 80 MB.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          Language
          <select
            disabled={!!progress}
            className="min-h-11 rounded-full bg-white px-3 text-base"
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
          <Button className="bg-white!" onClick={() => controller.current?.abort()}>Cancel</Button>
        ) : (
          <Button className="bg-white!" disabled={disabled} onClick={() => input.current?.click()}>
            <Icon name="upload" />
            Upload one take
          </Button>
        )}
      </div>
      <div role="status" className="mt-3 text-sm font-semibold empty:mt-0">
        {progress || result}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      </div>
    </details>
  );
}

export function ShootStep() {
  const { project, clips, timeline, update, updateShot, attachClip, removeClip, peek, importing, focusShot, setFocusShot } =
    useStudio();
  const { cheer, advance: moveOn } = useRewards();
  const list = project.shots;
  const [activeId, select] = useState(
    () => list.find((s) => s.id === focusShot)?.id ?? list.find((s) => !s.line && !s.clipId)?.id ?? list.find((s) => !s.clipId && !s.card)?.id,
  );
  // Opened on that shot once; next time, start from what is missing.
  useEffect(() => () => setFocusShot(null), [setFocusShot]);
  const active = list.find((s) => s.id === activeId) ?? list[0];
  const [camera, setCamera] = useState(false);
  const [replay, setReplay] = useState(false);
  const [drag, setDrag] = useState(false);
  const [jobs, setJobs] = useState<Record<string, string>>({});
  const [listening, setListening] = useState(false);
  const queue = useRef(Promise.resolve());
  const input = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const errorText = useErrorText();
  const preview = active?.clipId ? clips.get(active.clipId) : undefined;

  function nextEmpty(from: string) {
    const shots = peek().shots;
    const i = shots.findIndex((s) => s.id === from);
    return [...shots.slice(i + 1), ...shots.slice(0, i)].find((s) => !isFilmed(s) && jobs[s.id] !== "busy");
  }
  function applaud() {
    const { shots } = peek();
    const full = shots.filter(isFilmed).length;
    cheer(full === shots.length ? "All shots filmed" : `${full} of ${shots.length} shots filmed`);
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
      applaud();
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
    void Promise.all(files.map((file, index) => add(targets[index], file, file.name, false))).then((done) => {
      const next = done.every(Boolean) && nextEmpty(id);
      // Only move along if the person has not picked another shot meanwhile.
      if (next) select((now) => (now === id ? next.id : now));
    });
  }
  if (!active) return null;
  const n = list.indexOf(active) + 1;
  const full = list.filter(isFilmed).length;
  const busy = jobs[active.id] === "busy";
  const card = active.card && !!active.line.trim();
  const all = full === list.length;
  return (
    <div className="mx-auto flex w-full max-w-2xl grow flex-col">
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
      <div className="px-4 md:px-0">
        <StepHead title="Film it">
          {all
            ? "Every shot is in. On to the edit."
            : full
              ? `${full} down, ${list.length - full} to go${project.wins?.includes("shoot") ? "" : " to close this arc"}.`
              : "One line at a time. Retake it as often as you like."}
        </StepHead>
      </div>
      <ol
        inert={listening}
        aria-label="Your shots"
        className="mb-4 flex gap-2.5 overflow-x-auto px-4 pt-2 pb-2 [scrollbar-width:none] md:px-1"
      >
        {list.map((s, i) => {
          const clip = s.clipId ? clips.get(s.clipId) : undefined;
          const filled = isFilmed(s);
          return (
            <li key={s.id} className="shrink-0">
              <button
                aria-current={s.id === active.id ? "true" : undefined}
                aria-label={`Shot ${i + 1}, ${filled ? "ready" : jobs[s.id] === "busy" ? "preparing" : "empty"}: ${s.line || clip?.name || "your video"}`}
                onClick={() => select(s.id)}
                className={`relative grid h-24 w-[60px] place-items-center rounded-2xl font-display text-2xl font-bold transition-transform aria-[current]:-translate-y-1 aria-[current]:ring-3 aria-[current]:ring-ink ${filled ? "bg-white" : "bg-ink/10 text-umber aria-[current]:bg-white/60"}`}
              >
                {jobs[s.id] === "busy" ? (
                  <span className="spinner size-6!" />
                ) : clip ? (
                  <span className="size-full animate-pop overflow-hidden rounded-2xl">
                    <Poster clip={clip} />
                  </span>
                ) : filled ? (
                  <Icon name="text" size={24} />
                ) : (
                  i + 1
                )}
                {filled && (
                  <span className="absolute -right-1.5 -bottom-1.5 grid size-7 animate-pop place-items-center rounded-full border-[3px] border-signal bg-ink text-signal">
                    <Icon name="check" size={13} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <div
        className={`sheet ${drag ? "ring-4 ring-ink" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(active.id, Array.from(e.dataTransfer.files));
        }}
      >
        <div inert={listening}>
          <section
            key={active.id}
            aria-label={`Shot ${n}`}
            className={`relative flex min-h-[32dvh] animate-rise flex-col justify-end overflow-hidden rounded-3xl p-5 md:min-h-80 md:p-7 ${preview ? "bg-stage text-white" : "bg-butter"}`}
          >
            {preview && (
              <>
                <span className="absolute inset-0">
                  <Poster clip={preview} />
                </span>
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-stage/90 via-stage/25 to-transparent" />
                <button
                  aria-label="Replay this shot"
                  className="absolute inset-0 z-10 grid place-items-center pb-16"
                  onClick={() => setReplay(true)}
                >
                  <span className="grid size-16 place-items-center rounded-full bg-signal text-ink ring-4 ring-ink">
                    <Icon name="play" size={28} />
                  </span>
                </button>
              </>
            )}
            <span
              className={`absolute top-4 left-4 rounded-full px-3.5 py-1 font-display font-bold ${preview ? "bg-signal text-ink" : "bg-white"}`}
            >
              Shot {n}
              {card && " · text card"}
            </span>
            <p
              className={`relative mt-12 font-display leading-tight font-bold wrap-anywhere ${preview ? "line-clamp-3 text-xl" : active.line.length > 110 ? "text-2xl" : "text-3xl md:text-4xl"}`}
            >
              {active.line || preview?.name || "Add your video"}
            </p>
            {active.direction && <p className="relative mt-2 text-sm">{active.direction}</p>}
          </section>
          <div aria-live="polite">
            {list.map((s, i) =>
              jobs[s.id] && jobs[s.id] !== "busy" ? (
                <Notice key={s.id} tone="error">
                  {list.length > 1 && `Shot ${i + 1}: `}
                  {jobs[s.id]}
                </Notice>
              ) : null,
            )}
            {busy && (
              <p className="flex min-h-14 items-center justify-center gap-3 font-display text-lg">
                <span className="spinner" />
                Preparing video…
              </p>
            )}
          </div>
          {!busy && (
            <>
              {!card && (
                <div className="mt-4 flex gap-3 pb-1">
                  {(active.line || preview) && (
                    <Button
                      variant={preview ? "secondary" : "record"}
                      size="lg"
                      className="flex-1 px-4!"
                      onClick={() => setCamera(true)}
                    >
                      <Icon name="camera" size={22} />
                      {preview ? "Retake" : "Record"}
                    </Button>
                  )}
                  <Button
                    variant={!active.line && !preview ? "primary" : "secondary"}
                    size="lg"
                    className="flex-1 px-4!"
                    onClick={() => pick(active)}
                  >
                    <Icon name="upload" size={22} />
                    Upload
                  </Button>
                </div>
              )}
              <div className="mt-2 flex justify-center gap-1">
                {!preview && !card && list.length > 1 && (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      if (active.line.trim() && !window.confirm("Delete this line from your script?")) return;
                      const next = nextEmpty(active.id);
                      update({ shots: peek().shots.filter((s) => s.id !== active.id) });
                      if (next && next.id !== active.id) select(next.id);
                    }}
                  >
                    <Icon name="trash" />
                    Delete shot
                  </Button>
                )}
                {preview ? (
                  <Button
                    variant="quiet"
                    className="text-rec"
                    onClick={() => {
                      if (window.confirm("Remove this clip?")) removeClip(active.id);
                    }}
                  >
                    <Icon name="trash" />
                    Remove clip
                  </Button>
                ) : (
                  active.line.trim() && (
                    <Button
                      variant={card ? "secondary" : "quiet"}
                      className={card ? "mt-2" : ""}
                      onClick={() => {
                        updateShot(active.id, { card: !active.card });
                        if (!active.card) applaud();
                      }}
                    >
                      <Icon name={card ? "camera" : "text"} />
                      {card ? "Film this instead" : "Use a text card"}
                    </Button>
                  )
                )}
              </div>
            </>
          )}
        </div>
        {!all && full > 0 && (
          <p className="mt-1 text-center text-sm text-soft">Move on whenever you like. Empty shots are left out of the reel.</p>
        )}
        <OneTake onBusy={setListening} disabled={Object.values(jobs).includes("busy")} />
        {timeline.frames > 0 && (
          <ActionBar>
            <Button
              variant={all ? "primary" : "dark"}
              size="lg"
              disabled={listening || importing}
              onClick={() => moveOn("cut")}
            >
              Cut it <Icon name="arrow" />
            </Button>
          </ActionBar>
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
          n={n}
          close={() => setCamera(false)}
          upload={() => {
            setCamera(false);
            pick(active);
          }}
          useTake={async (file) => {
            if (!(await add(active, file, `Take ${n}`, true))) return;
            const next = nextEmpty(active.id);
            if (next) select(next.id);
            else setCamera(false);
          }}
        />
      )}
    </div>
  );
}
