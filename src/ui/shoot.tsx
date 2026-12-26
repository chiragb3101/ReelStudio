"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, type ListenProgress } from "@/core/listen";
import { hasScene, isFilmed, newShot } from "@/core/project";
import type { Clip, Shot } from "@/core/types";
import { useStudio } from "@/state/studio";
import {
  ActionBar,
  Button,
  Dialog,
  Icon,
  IconButton,
  Notice,
  Poster,
  Row,
  StepHead,
  useErrorText,
} from "./kit";
import { Camera } from "./camera";
import { useRewards } from "./rewards";
import { SceneThumb } from "./scene";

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
      className="max-h-[65dvh] w-full rounded-2xl bg-stage"
      onTimeUpdate={(e) => {
        if (e.currentTarget.currentTime >= shot.trimEnd) {
          e.currentTarget.pause();
          e.currentTarget.currentTime = shot.trimStart;
        }
      }}
    />
  );
}
function OneTake({ close }: { close: () => void }) {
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
    }
  }
  return (
    <Dialog open title="Filmed in one take" onClose={close}>
      <p className="text-soft">
        We’ll listen for your lines and cut the video up. The first time downloads about 80 MB.
      </p>
      <label className="mt-6 flex items-center justify-between gap-4">
        Language
        <select
          disabled={!!progress}
          className="min-h-11 rounded-full bg-mist px-4 text-base"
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
      <p role="status" className="mt-4 text-sm empty:mt-0">
        {progress || result}
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      {progress ? (
        <Button size="lg" className="mt-6 w-full" onClick={() => controller.current?.abort()}>
          Cancel
        </Button>
      ) : result ? (
        <Button variant="primary" size="lg" className="mt-6 w-full" onClick={close}>
          Done
        </Button>
      ) : (
        <Button variant="primary" size="lg" className="mt-6 w-full" onClick={() => input.current?.click()}>
          <Icon name="upload" />
          Upload one take
        </Button>
      )}
    </Dialog>
  );
}

export function ShootStep() {
  const { project, clips, update, updateShot, attachClip, removeClip, peek, timeline, importing, focusShot, setFocusShot } =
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
  const [sheet, setSheet] = useState<"more" | "onetake" | null>(null);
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
    if (!first || !files.length || jobs[id] === "busy") return;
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
  const filled = isFilmed(active);
  const scene = !active.clipId && hasScene(active) ? timeline.segments.find((s) => s.shot.id === active.id) : undefined;
  const madeSome = list.some(hasScene);
  const all = full === list.length;
  /** Picks a thing to do from the sheet, which gets out of the way first. */
  const then = (act: () => void) => () => {
    setSheet(null);
    act();
  };
  return (
    <div
      className="page"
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
      <StepHead title="Film it" aside={all ? (madeSome ? "All shots ready" : "All shots filmed") : `${full} of ${list.length}`} />
      <section
        key={active.id}
        aria-label={`Shot ${n}`}
        className={`relative flex min-h-64 grow animate-rise flex-col overflow-hidden rounded-3xl p-6 md:min-h-96 ${preview ? "bg-stage text-white" : "bg-butter"} ${drag ? "ring-4 ring-ink" : ""}`}
      >
        {preview && (
          <>
            <span className="absolute inset-0">
              <Poster clip={preview} />
            </span>
            <button
              aria-label="Replay this shot"
              className="absolute inset-0 grid place-items-center"
              onClick={() => setReplay(true)}
            >
              <span className="grid size-16 place-items-center rounded-full bg-white text-ink">
                <Icon name="play" size={26} />
              </span>
            </button>
          </>
        )}
        {!busy && (
          <IconButton
            label="More options"
            variant={preview ? "secondary" : "quiet"}
            className="absolute! top-3 right-3 z-10"
            onClick={() => setSheet("more")}
          >
            <Icon name="more" size={22} />
          </IconButton>
        )}
        {busy ? (
          <p className="m-auto flex items-center gap-3">
            <span className="spinner" />
            Preparing video…
          </p>
        ) : (
          !preview && (
            <div className={`my-auto ${scene ? "flex items-center gap-6 pt-8" : ""}`}>
              {scene && <SceneThumb segment={scene} className="w-28 shrink-0 rounded-2xl md:w-40" />}
              <div className="min-w-0">
                <p
                  className={`font-display font-bold wrap-anywhere ${scene ? "text-xl leading-7" : "pr-8 text-[28px] leading-9"}`}
                >
                  {active.line || "Add your video"}
                </p>
                {active.direction && <p className="mt-3 text-sm text-umber">{active.direction}</p>}
              </div>
            </div>
          )
        )}
      </section>
      {list.length > 1 && (
        <ol
          aria-label="Your shots"
          className="-mx-6 mt-4 flex gap-2 overflow-x-auto px-6 py-1 [scrollbar-width:none]"
        >
          {list.map((s, i) => {
            const clip = s.clipId ? clips.get(s.clipId) : undefined;
            const made = !clip && hasScene(s) ? timeline.segments.find((x) => x.shot.id === s.id) : undefined;
            return (
              <li key={s.id} className="shrink-0">
                <button
                  aria-current={s.id === active.id ? "true" : undefined}
                  aria-label={`Shot ${i + 1}, ${isFilmed(s) ? "ready" : jobs[s.id] === "busy" ? "preparing" : "empty"}: ${s.line || clip?.name || "your video"}`}
                  onClick={() => select(s.id)}
                  className={`grid h-16 w-12 place-items-center overflow-hidden rounded-xl text-sm aria-[current]:ring-2 aria-[current]:ring-ink aria-[current]:ring-offset-2 ${isFilmed(s) ? "bg-butter" : "bg-mist text-soft"}`}
                >
                  {jobs[s.id] === "busy" ? (
                    <span className="spinner" />
                  ) : clip ? (
                    <span className="size-full animate-pop">
                      <Poster clip={clip} />
                    </span>
                  ) : made ? (
                    <SceneThumb segment={made} className="size-full" />
                  ) : isFilmed(s) ? (
                    <Icon name="text" />
                  ) : (
                    i + 1
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <div aria-live="polite">
        {list.map((s, i) =>
          jobs[s.id] && jobs[s.id] !== "busy" ? (
            <Notice key={s.id} tone="error">
              {list.length > 1 && `Shot ${i + 1}: `}
              {jobs[s.id]}
            </Notice>
          ) : null,
        )}
      </div>
      <ActionBar>
        {scene && !busy && (
          <Button size="lg" onClick={() => setCamera(true)}>
            <span aria-hidden="true" className="size-3 rounded-full bg-rec" />
            Film this
          </Button>
        )}
        {filled || (busy && all) ? (
          <Button variant={all ? "primary" : "secondary"} size="lg" disabled={importing} onClick={() => moveOn("cut")}>
            Cut it
          </Button>
        ) : (
          <>
            <Button size="lg" disabled={busy} variant={active.line ? "secondary" : "primary"} onClick={() => pick(active)}>
              Upload
            </Button>
            {active.line && (
              <Button variant="primary" size="lg" disabled={busy} onClick={() => setCamera(true)}>
                <span aria-hidden="true" className="size-3 rounded-full bg-rec" />
                Record
              </Button>
            )}
          </>
        )}
      </ActionBar>
      <Dialog open={sheet === "more"} title={`Shot ${n}`} onClose={() => setSheet(null)}>
        {filled && !card && <Row icon="camera" label={scene ? "Film this shot" : "Retake"} onClick={then(() => setCamera(true))} />}
        {filled && !card && <Row icon="upload" label={scene ? "Upload a clip instead" : "Upload another"} onClick={then(() => pick(active))} />}
        {card && (
          <Row
            icon="camera"
            label="Film this instead"
            onClick={then(() => updateShot(active.id, { card: false }))}
          />
        )}
        {!filled && active.line.trim() && (
          <Row
            icon="text"
            label="Use a text card"
            onClick={then(() => {
              updateShot(active.id, { card: true });
              applaud();
            })}
          />
        )}
        {list.some((s) => s.line.trim()) && (
          <Row icon="film" label="I filmed it all in one take" onClick={() => setSheet("onetake")} />
        )}
        {!filled && full > 0 && (
          <Row icon="arrow" label="Cut it without the empty shots" onClick={then(() => moveOn("cut"))} />
        )}
        {preview ? (
          <Row
            icon="trash"
            label="Remove clip"
            danger
            onClick={then(() => {
              if (window.confirm("Remove this clip?")) removeClip(active.id);
            })}
          />
        ) : (
          list.length > 1 && (
            <Row
              icon="trash"
              label="Delete shot"
              danger
              onClick={then(() => {
                if (active.line.trim() && !window.confirm("Delete this line from your script?")) return;
                const next = nextEmpty(active.id);
                update({ shots: peek().shots.filter((s) => s.id !== active.id) });
                if (next && next.id !== active.id) select(next.id);
              })}
            />
          )
        )}
      </Dialog>
      {sheet === "onetake" && <OneTake close={() => setSheet(null)} />}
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
