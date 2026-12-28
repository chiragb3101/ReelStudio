"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, type ListenProgress } from "@/core/listen";
import { ANGLE_INFO } from "@/core/angles";
import { hasScene, isFilmed, needsVoice, newShot, ownTakes, plainWords, voiceOf } from "@/core/project";
import type { Clip, Layout, MadeVoice, Role, Shot } from "@/core/types";
import { useMaker } from "@/state/maker";
import { useStudio } from "@/state/studio";
import { AngleGuide } from "./angle";
import { mediaAccept, Working } from "./idea";
import {
  ActionBar,
  Button,
  Dialog,
  Icon,
  IconButton,
  Notice,
  PasteHint,
  Poster,
  Row,
  StepHead,
  useErrorText,
  usePastedFiles,
  type IconName,
} from "./kit";
import { Camera } from "./camera";
import { useRewards } from "./rewards";
import { CoachSheet } from "./review-sheet";
import { PairSheet } from "./pair-sheet";
import { SceneThumb } from "./scene";
import { PickVoice, SayIt } from "./voice";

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

const facesAway = (s: Shot) => s.role === "camera" && !!s.angle && !!ANGLE_INFO[s.angle].rear;
const ROLE_ICON: Record<Role, IconName> = { camera: "camera", asset: "picture", graphic: "spark" };

/** What the framing has to allow for, when an animation shares it. */
const LEAVE_ROOM: Partial<Record<Layout, string>> = {
  over: "Leave some space above your head for the animation.",
  behind: "You’ll be cut out in front of an animation, so step back until your waist shows.",
  below: "Your half is the top one: head and shoulders.",
  above: "Your half is the bottom one: head and shoulders.",
  corner: "You’ll be small in a corner, so keep it to head and shoulders.",
};

/** What to do for one planned shot, and how to frame it. */
function Brief({ shot }: { shot: Shot }) {
  const { project } = useStudio();
  const angle = shot.role === "camera" && shot.angle;
  const asset = shot.role === "asset" ? project.brief?.assets.find((a) => a.id === shot.asset) : undefined;
  return (
    <div className="my-auto grid gap-5 pt-6">
      {angle ? (
        <div className="flex items-center gap-4">
          <span className="grid h-32 w-18 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-ink bg-white">
            <AngleGuide angle={angle} className="size-full" />
          </span>
          <p className="min-w-0 text-sm text-umber">
            <span className="block text-lg font-semibold text-ink">{ANGLE_INFO[angle].name}</span>
            {ANGLE_INFO[angle].how}
          </p>
        </div>
      ) : (
        shot.role === "asset" && (
          <p className="flex items-center gap-3 pr-8 text-lg font-semibold">
            <Icon name="picture" size={26} className="shrink-0" />
            <span>
              {asset?.name ?? "Something to show"}
              <PasteHint lead="Paste" />
            </span>
          </p>
        )
      )}
      <p className="font-display text-[28px] leading-9 font-bold wrap-anywhere">{shot.line || "Add your video"}</p>
      {(LEAVE_ROOM[(angle && shot.layout) || "full"] || (shot.direction && shot.direction !== asset?.name)) && (
        <p className="-mt-2 text-sm text-umber">
          {shot.direction !== asset?.name && shot.direction} {angle && LEAVE_ROOM[shot.layout ?? "full"]}
        </p>
      )}
    </div>
  );
}

export function ShootStep() {
  const {
    project, ai, copiesVoices, clips, update, updateShot, attachClip, attachAsset, removeClip, peek, timeline, importing,
    focusShot, setFocusShot,
  } = useStudio();
  const maker = useMaker();
  const [makeError, setMakeError] = useState("");
  const [saying, setSaying] = useState(false);
  /** What a voice is being picked for: lines that have a picture, or every empty shot. */
  const [picking, setPicking] = useState<"read" | "fill" | null>(null);
  const assetInput = useRef<HTMLInputElement>(null);
  const { cheer, advance: moveOn } = useRewards();
  const list = project.shots;
  const [activeId, select] = useState(
    () => list.find((s) => s.id === focusShot)?.id ?? list.find((s) => !s.line && !s.clipId)?.id ?? list.find((s) => !isFilmed(s))?.id,
  );
  // Opened on that shot once; next time, start from what is missing.
  useEffect(() => () => setFocusShot(null), [setFocusShot]);
  const active = list.find((s) => s.id === activeId) ?? list[0];
  const [camera, setCamera] = useState(false);
  const [replay, setReplay] = useState(false);
  const [coached, setCoached] = useState(false);
  const [drag, setDrag] = useState(false);
  const [jobs, setJobs] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<"more" | "onetake" | "phone" | null>(null);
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
    if (full) cheer(full === shots.length ? "All shots ready" : `${full} of ${shots.length} shots ready`);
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
  async function show(s: Shot, file: File) {
    if (!s.asset) return;
    setJobs((j) => ({ ...j, [s.id]: "busy" }));
    try {
      await attachAsset(s.asset, file, file.name);
      setJobs((j) => ({ ...j, [s.id]: "" }));
      applaud();
    } catch (e) {
      setJobs((j) => ({ ...j, [s.id]: errorText(e) }));
    }
  }
  async function make(voice: MadeVoice, what: "read" | "fill") {
    setPicking(null);
    setMakeError("");
    update({ voice });
    try {
      if (await (what === "fill" ? maker.fill() : maker.refresh())) applaud();
    } catch (e) {
      setMakeError(errorText(e));
    }
  }
  function upload(id: string, files: File[]) {
    const first = list.find((s) => s.id === id);
    if (!first || !files.length || jobs[id] === "busy") return;
    const i = list.indexOf(first);
    const targets = [
      first,
      ...[...list.slice(i + 1), ...list.slice(0, i)].filter(
        (s) => s.id !== first.id && (!s.role || s.role === "camera") && !s.clipId && !s.card && jobs[s.id] !== "busy",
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
  const refuse = (why: string) => active && setJobs((j) => ({ ...j, [active.id]: why }));
  /** Files dropped or pasted on the page: something to show where that is asked for, otherwise takes. */
  function take(files: File[]) {
    if (!active || !files.length || jobs[active.id] === "busy") return;
    if (active.role === "asset" && !active.clipId && !active.picture) return void show(active, files[0]);
    if (files.some((f) => f.type.startsWith("image/"))) {
      return void refuse(
        active.role === "asset"
          ? "This shot already has something to show. To swap it, open More options."
          : "Pictures go in a shot that shows something of yours. This one takes a video.",
      );
    }
    upload(active.id, files);
  }
  // What is already there is only replaced from the menu, never by a stray paste.
  usePastedFiles(
    (files) => (active?.clipId ? refuse("This shot already has a video. To swap it, open More options.") : take(files)),
    !!active && !maker.making,
  );
  if (!active) return null;
  if (maker.making) return <Working making={maker.making} stop={maker.stop} />;
  const n = list.indexOf(active) + 1;
  const full = list.filter(isFilmed).length;
  const busy = jobs[active.id] === "busy";
  const card = active.card && !!active.line.trim();
  const filled = isFilmed(active);
  const scene = !active.clipId && hasScene(active) ? timeline.segments.find((s) => s.shot.id === active.id) : undefined;
  const wantsAsset = active.role === "asset" && !active.clipId && !active.picture;
  /** Something is on screen, and the line still has to be said over it. */
  const unsaid = !!active.role && !filled && !wantsAsset && (active.clipId ? !!active.voiceOver : hasScene(active));
  const toRead = list.some((s) => s.role && s.voice?.by !== "me" && needsVoice(s, voiceOf(project)));
  const canVoice = ai || copiesVoices;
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
        take(Array.from(e.dataTransfer.files));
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
      <input
        hidden
        type="file"
        accept={mediaAccept}
        ref={assetInput}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void show(active, file);
          e.target.value = "";
        }}
      />
      <StepHead title="Film it" aside={all ? "All shots ready" : `${full} of ${list.length}`} />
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
          !preview && active.role && !scene ? (
            <Brief shot={active} />
          ) : !preview && (
            <div className={`my-auto ${scene ? "flex items-center gap-6 pt-8" : ""}`}>
              {scene && <SceneThumb segment={scene} className="w-28 shrink-0 rounded-2xl md:w-40" />}
              <div className="min-w-0">
                <p
                  className={`font-display font-bold wrap-anywhere ${scene ? "text-xl leading-7" : "pr-8 text-[28px] leading-9"}`}
                >
                  {active.line || "Add your video"}
                </p>
                {active.role ? (
                  <p className="mt-3 flex items-center gap-2 text-sm text-umber">
                    <Icon name={unsaid ? "mic" : "check"} />
                    {unsaid ? "Say this line over it" : "Ready"}
                  </p>
                ) : (
                  active.direction && <p className="mt-3 text-sm text-umber">{active.direction}</p>
                )}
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
                  className={`relative grid h-16 w-12 place-items-center overflow-hidden rounded-xl text-sm aria-[current]:ring-2 aria-[current]:ring-ink aria-[current]:ring-offset-2 ${isFilmed(s) ? "bg-butter" : "bg-mist text-soft"}`}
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
                  ) : s.role ? (
                    <Icon name={ROLE_ICON[s.role]} />
                  ) : (
                    i + 1
                  )}
                  {s.role && !isFilmed(s) && (clip || made) && (
                    <span className="absolute inset-0 grid place-items-center bg-white/70 text-ink">
                      <Icon name="mic" />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {list.some((s) => s.line.trim() && (!s.role || s.role === "camera")) && !all && (
        // On a phone the camera is already in the hand.
        <Button variant="quiet" className="mt-3 -ml-5 hidden self-start lg:pointer-fine:inline-flex" onClick={() => setSheet("phone")}>
          <Icon name="camera" />
          Film with your phone
        </Button>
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
        {makeError && <Notice tone="error">{makeError}</Notice>}
      </div>
      <ActionBar>
        {ai && preview && filled && active.line.trim() && (!active.role || active.role === "camera") && !busy && (
          <Button size="lg" onClick={() => setCoached(true)}>
            How was it?
          </Button>
        )}
        {scene && !active.role && !busy && (
          <Button size="lg" onClick={() => setCamera(true)}>
            <span aria-hidden="true" className="size-3 rounded-full bg-rec" />
            Film this
          </Button>
        )}
        {(filled && all) || (busy && all) ? (
          <Button variant="primary" size="lg" disabled={importing} onClick={() => moveOn("cut")}>
            Cut it
          </Button>
        ) : filled ? (
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              const next = nextEmpty(active.id);
              if (next) select(next.id);
            }}
          >
            Next shot
          </Button>
        ) : wantsAsset ? (
          <Button variant="primary" size="lg" disabled={busy} onClick={() => assetInput.current?.click()}>
            <Icon name="upload" />
            Add it
          </Button>
        ) : unsaid ? (
          <Button variant="primary" size="lg" disabled={busy} onClick={() => setSaying(true)}>
            <Icon name="mic" />
            Say it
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
        {active.role === "asset" && !wantsAsset && (
          <Row icon="picture" label="Change what it shows" onClick={then(() => assetInput.current?.click())} />
        )}
        {active.role && active.line.trim() && !unsaid && (preview || scene) && (
          <Row icon="mic" label={active.voice ? "Say it again" : "Say it over the video"} onClick={then(() => setSaying(true))} />
        )}
        {active.role && active.role !== "camera" && (
          <Row
            icon="camera"
            label="Film it instead"
            onClick={then(() => {
              updateShot(active.id, (s) => ({
                role: "camera",
                // Footage they put here themselves is a take, and stays.
                ...(ownTakes({ shots: [{ ...s, voice: null }], brief: project.brief }).length ? {} : { clipId: null, captions: null }),
                picture: null,
                framing: "fill",
                voiceOver: false,
                // Big lettering of the line is for a full screen, not for over a face.
                graphic: s.graphic?.kind === "words" ? null : (s.graphic ?? null),
              }));
            })}
          />
        )}
        {active.role && active.role !== "graphic" && !active.clipId && !active.picture && active.line.trim() && (
          <Row
            icon="spark"
            label="Use a motion graphic instead"
            onClick={then(() => updateShot(active.id, (s) => ({ role: "graphic", graphic: s.graphic ?? plainWords(s.line) })))}
          />
        )}
        {(filled || preview) && !card && (!active.role || active.role === "camera") && (
          <>
            <Row icon="camera" label={scene ? "Film this shot" : "Retake"} onClick={then(() => setCamera(true))} />
            <Row icon="upload" label={scene ? "Upload a clip instead" : "Upload another"} onClick={then(() => pick(active))} />
          </>
        )}
        {card && (
          <Row
            icon="camera"
            label="Film this instead"
            onClick={then(() => updateShot(active.id, { card: false }))}
          />
        )}
        {!filled && !active.role && active.line.trim() && (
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
        {canVoice && toRead && (
          <Row icon="play" label="Read the unsaid lines for me" onClick={then(() => setPicking("read"))} />
        )}
        {ai && !all && list.some((s) => s.role) && (
          <Row icon="spark" label="Fill the empty shots for me" onClick={then(() => setPicking("fill"))} />
        )}
        {!all && timeline.frames > 0 && (
          <Row
            icon="arrow"
            label={list.some((s) => s.role) ? "Cut it as it is" : "Cut it without the empty shots"}
            onClick={then(() => moveOn("cut"))}
          />
        )}
        {preview && active.role !== "asset" ? (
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
      {sheet === "phone" && <PairSheet add={(s, file) => add(s, file, `Take ${list.findIndex((x) => x.id === s.id) + 1}`, true)} close={() => setSheet(null)} />}
      {sheet === "onetake" && <OneTake close={() => setSheet(null)} />}
      {replay && preview && (
        <Dialog open title="Replay" onClose={() => setReplay(false)}>
          <Replay shot={active} clip={preview} />
        </Dialog>
      )}
      {coached && preview && (
        <CoachSheet
          shot={active}
          clip={preview}
          close={() => setCoached(false)}
          onRetake={() => {
            setCoached(false);
            setCamera(true);
          }}
        />
      )}
      {picking && <PickVoice close={() => setPicking(null)} onPick={(voice) => void make(voice, picking)} />}
      {saying && (
        <SayIt
          shot={active}
          close={() => setSaying(false)}
          onDone={() => {
            setSaying(false);
            applaud();
            const next = nextEmpty(active.id);
            if (next) select(next.id);
          }}
        />
      )}
      {camera && active && (
        <Camera
          key={String(facesAway(active))}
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
            // The next one may be something to show, or a line to say.
            if (!next || (next.role && next.role !== "camera")) setCamera(false);
          }}
        />
      )}
    </div>
  );
}
