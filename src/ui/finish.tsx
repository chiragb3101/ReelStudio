"use client";

import { useEffect, useRef, useState } from "react";
import { askAi } from "@/core/ai";
import { drawCover, type Picture } from "@/core/draw";
import { exportReel, type ExportResult } from "@/core/export";
import { grabFrame, openPicture } from "@/core/media";
import { loadFonts } from "@/core/paint";
import { coverTitle, photoCredits, postText, projectTitle, wholePost } from "@/core/project";
import { segmentAt, type Segment } from "@/core/timeline";
import { FPS, FRAME_H, FRAME_W, MAX_REEL_SECONDS, type CoverLayout, type Project } from "@/core/types";
import { useStudio } from "@/state/studio";
import { useWorkshop } from "@/state/workshop";
import { ActionBar, Button, Dialog, Icon, Notice, Row, Segmented, Slider, StepHead, timecode, useErrorText } from "./kit";
import { DirectChat } from "./chat";
import { InstagramSheet, useInstagram } from "./instagram-sheet";
import { useRewards } from "./rewards";
import { Ring } from "./ring";

/** The last finished file, kept while the person steps back and forth without editing. */
let lastExport: { key: string; result: ExportResult } | null = null;
const exportKey = (p: Project) => JSON.stringify([p.id, p.shots, p.style, p.look, p.music && { ...p.music, tracks: null, song: null }]);

function fileName(p: Project, suffix: string) {
  const slug = projectTitle(p)
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || "reel"}${suffix}`;
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  // Safari reads the URL after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const size = (bytes: number) => `${(bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0)} MB`;

type Job = { state: "idle" } | { state: "working"; fraction: number; left: number | null } | { state: "failed"; message: string };

function useExport() {
  const { project, clips, peek } = useStudio();
  const { premiere } = useRewards();
  const key = exportKey(project);
  const [job, setJob] = useState<Job>({ state: "idle" });
  const [made, setMade] = useState(lastExport);
  // Checked on every render: a file from before the last change must never be offered.
  const result = made?.key === key ? made.result : null;
  const video = useRef<HTMLVideoElement>(null);
  const abort = useRef<AbortController | null>(null);
  const errorText = useErrorText();
  useEffect(() => () => abort.current?.abort(), []);

  const working = job.state === "working";
  useEffect(() => {
    if (!working) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [working]);

  const start = async () => {
    const control = new AbortController();
    abort.current = control;
    setJob({ state: "working", fraction: 0, left: null });
    // Without this a phone screen turns off and suspends the export.
    const lock = await navigator.wakeLock?.request("screen").catch(() => null);
    const began = performance.now();
    let shown = 0;
    try {
      const done = await exportReel({
        project,
        clips,
        signal: control.signal,
        onProgress: (fraction) => {
          const now = performance.now();
          if (now - shown < 200) return;
          shown = now;
          const spent = (now - began) / 1000;
          setJob({
            state: "working",
            fraction,
            left: spent > 2 ? (spent / fraction) * (1 - fraction) : null,
          });
        },
      });
      control.signal.throwIfAborted();
      lastExport = { key, result: done };
      setMade(lastExport);
      setJob({ state: "idle" });
      if (exportKey(peek()) === key) premiere(done.blob, () => void video.current?.play().catch(() => undefined));
    } catch (e) {
      setJob(control.signal.aborted ? { state: "idle" } : { state: "failed", message: errorText(e) });
    } finally {
      void lock?.release().catch(() => undefined);
    }
  };
  return { job, result, video, start, cancel: () => abort.current?.abort() };
}

function Finished({
  result,
  name,
  video,
}: {
  result: ExportResult;
  name: string;
  video: React.RefObject<HTMLVideoElement | null>;
}) {
  const [shareError, setShareError] = useState("");
  const [file] = useState(() => new File([result.blob], name, { type: "video/mp4" }));
  const canShare =
    typeof navigator.canShare === "function" &&
    window.matchMedia("(pointer: coarse)").matches &&
    navigator.canShare({ files: [file] });
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const url = URL.createObjectURL(result.blob);
    el.setAttribute("src", url);
    return () => {
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [result, video]);
  return (
    <div className="grid gap-3">
      <video ref={video} controls playsInline className="mx-auto aspect-9/16 max-h-[48dvh] rounded-2xl bg-stage" />
      <p role="status" className="mb-2 text-center text-sm text-soft tabular-nums">
        {timecode(result.seconds)} · {size(result.blob.size)}
      </p>
      {canShare && (
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            setShareError("");
            navigator.share({ files: [file] }).catch((e: unknown) => {
              if (!(e instanceof DOMException && e.name === "AbortError")) {
                setShareError("Sharing didn’t open. Use Download MP4 instead.");
              }
            });
          }}
        >
          <Icon name="share" />
          Save or share
        </Button>
      )}
      <Button variant={canShare ? "secondary" : "primary"} size="lg" onClick={() => save(result.blob, name)}>
        <Icon name="download" />
        Download MP4
      </Button>
      {shareError && <Notice tone="error">{shareError}</Notice>}
    </div>
  );
}

function CoverEditor() {
  const { project, clips, timeline, update } = useStudio();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [picture, setPicture] = useState<{ key: string; pic: Picture | null } | null>(null);
  const [error, setError] = useState("");
  const { cover, style } = project;
  const title = coverTitle(project);

  const chosen: Segment | undefined =
    timeline.segments.find((s) => s.shot.id === cover.shotId) ?? timeline.segments[0];
  const time =
    chosen && chosen.shot.id === cover.shotId
      ? Math.min(Math.max(cover.time, chosen.sourceStart), chosen.sourceStart + (chosen.frames - 1) / FPS)
      : (chosen?.sourceStart ?? 0) + Math.min(1, (chosen?.frames ?? 0) / FPS / 2);
  const frame = chosen ? chosen.startFrame + Math.round((time - chosen.sourceStart) * FPS) : 0;
  const clip = chosen?.shot.clipId ? clips.get(chosen.shot.clipId) : undefined;
  const still = !clip && chosen?.shot.picture ? clips.get(chosen.shot.picture) : undefined;
  const wanted = clip ? `${clip.id}:${time.toFixed(2)}` : (still?.id ?? "card");

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void (async () => {
        const image = clip ? await grabFrame(clip.blob, time).catch(() => null) : null;
        const pic = still ? await openPicture(still) : image && { image, width: image.width, height: image.height };
        if (live) setPicture({ key: wanted, pic });
      })();
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [clip, still, time, wanted]);

  useEffect(() => {
    let live = true;
    void loadFonts().then(() => {
      const ctx = canvas.current?.getContext("2d");
      if (!live || !ctx || !picture || !chosen) return;
      drawCover(ctx, picture.pic, { title, layout: cover.layout }, chosen.shot, style.accent);
    });
    return () => {
      live = false;
    };
  }, [picture, title, cover.layout, chosen, style.accent]);

  const set = (patch: Partial<Project["cover"]>) => update((p) => ({ cover: { ...p.cover, ...patch } }));

  return (
    <div>
      <div className="grid gap-6">
        <div className="mx-auto w-[136px]">
          <div className="relative">
            <canvas
              ref={canvas}
              width={FRAME_W}
              height={FRAME_H}
              role="img"
              aria-label={`Cover: ${title}`}
              className="w-full rounded-2xl bg-stage"
            />
            <div aria-hidden="true" className="absolute inset-x-0 top-[12.5%] bottom-[12.5%] border-y border-dashed border-white mix-blend-difference" />
          </div>
        </div>
        <div className="grid content-start gap-4">
          <label>
            <span className="sr-only">Title</span>
            <textarea
              rows={2}
              value={title}
              maxLength={120}
              onChange={(e) => set({ title: e.target.value })}
              className="field resize-none"
            />
          </label>
          <Slider
            label="Picture"
            value={frame}
            min={0}
            max={Math.max(0, timeline.frames - 1)}
            step={1}
            format={(v) => timecode(v / FPS)}
            onChange={(v) => {
              const s = segmentAt(timeline, v);
              if (s) set({ shotId: s.shot.id, time: s.sourceStart + (v - s.startFrame) / FPS });
            }}
          />
          <Segmented<CoverLayout>
            label="Title position"
            value={cover.layout}
            options={[
              { value: "top", label: "Top" },
              { value: "bottom", label: "Bottom" },
              { value: "split", label: "Band" },
            ]}
            onChange={(layout) => set({ layout })}
          />
          <Button
            variant="primary"
            size="lg"
            disabled={picture?.key !== wanted}
            onClick={() => {
              setError("");
              canvas.current?.toBlob(
                (blob) =>
                  blob
                    ? save(blob, fileName(project, "-cover.jpg"))
                    : setError("The cover couldn’t be saved. Try again."),
                "image/jpeg",
                0.92,
              );
            }}
          >
            <Icon name="download" />
            Download cover
          </Button>
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </div>
    </div>
  );
}

function PostEditor() {
  const { project, ai, update, isOpen } = useStudio();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [before, setBefore] = useState<{ text: string | null } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const errorText = useErrorText();
  const text = postText(project);
  const credits = photoCredits(project);
  const long = wholePost(project).length;
  const script = project.shots.map((s) => s.line.trim().slice(0, 600)).filter(Boolean).slice(0, 20);

  const write = async () => {
    const control = new AbortController();
    request.current = control;
    setBusy(true);
    setNote(null);
    try {
      const { text: written } = await askAi({ task: "post", script, tone: project.tone, lang: project.language }, control.signal);
      if (control.signal.aborted || !isOpen(project.id)) return;
      setBefore({ text: project.postText });
      update({ postText: written });
    } catch (e) {
      if (!control.signal.aborted) setNote({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(wholePost(project));
      setNote({ tone: "info", text: "Copied." });
    } catch {
      field.current?.select();
      setNote({ tone: "info", text: "Selected. Press copy on your keyboard or in the menu." });
    }
  };

  return (
    <div>
      <label className="block text-sm text-soft">
        {project.postText === null ? "Your script, ready to edit into a post." : "Paste this under your reel."}
        <textarea
          ref={field}
          rows={8}
          readOnly={busy}
          value={text}
          placeholder="What should people read under the video?"
          onChange={(e) => update({ postText: e.target.value })}
          className="field mt-3 resize-none"
        />
      </label>
      {credits && <p className="mt-2 text-sm wrap-anywhere text-soft">Added under your text, because their licence asks for it: {credits}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={!long} onClick={() => void copy()}>
          <Icon name="copy" />
          Copy text
        </Button>
        {ai && script.length > 0 && (
          <Button busy={busy} onClick={() => void write()}>
            Write it for me
          </Button>
        )}
        {before && (
          <Button
            variant="quiet"
            onClick={() => {
              update({ postText: before.text });
              setBefore(null);
            }}
          >
            Undo
          </Button>
        )}
        {long > 2200 && (
          <span className="ml-auto text-sm text-rec tabular-nums">{long} / 2200</span>
        )}
      </div>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </div>
  );
}

function Making({ fraction, left }: { fraction: number; left: number | null }) {
  const round = 2 * Math.PI * 54;
  return (
    <>
      <div
        role="progressbar"
        aria-label="Making your video"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(fraction * 100)}
        className="relative grid size-52 place-items-center"
      >
        <svg viewBox="0 0 120 120" aria-hidden="true" className="absolute inset-0 -rotate-90">
          <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="8" className="text-mist" />
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={round}
            strokeDashoffset={round * (1 - fraction)}
            className="text-ink transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        <div className="text-center">
          <p className="font-display text-4xl leading-none font-bold tabular-nums">
            {Math.floor(fraction * 100)}%
          </p>
        </div>
      </div>
      <p className="text-soft">
        Keep this tab open.
        {left !== null && ` About ${Math.max(1, Math.round(left))}s left.`}
      </p>
    </>
  );
}

export function FinishStep() {
  const { project, timeline, setStep, startProject, importing } = useStudio();
  const { job, result, video, start, cancel } = useExport();
  const { left } = useWorkshop();
  const instagram = useInstagram();
  const [sheet, setSheet] = useState<"cover" | "post" | "instagram" | null>(null);
  const wins = project.wins ?? [];
  const tooLong = timeline.seconds > MAX_REEL_SECONDS;

  if (!timeline.segments.length) {
    return (
      <div className="page">
        <StepHead title="Finish it">Film or add at least one shot first.</StepHead>
        <ActionBar>
          <Button variant="primary" size="lg" onClick={() => setStep("shoot")}>
            Film something
          </Button>
        </ActionBar>
      </div>
    );
  }
  return (
    <div className="page">
      <StepHead title="Finish it" aside={result ? "Ready to post" : timecode(timeline.seconds)} />
      <section aria-label="Your video" className="flex grow flex-col justify-center py-4">
        {result ? (
          <Finished key={result.blob.size} result={result} video={video} name={fileName(project, ".mp4")} />
        ) : (
          <div className="grid justify-items-center gap-6 text-center">
            {job.state === "working" ? (
              <Making fraction={job.fraction} left={job.left} />
            ) : (
              <>
                <Ring done={wins} width={8} className="size-52">
                  <span className="font-display text-4xl font-bold tabular-nums">
                    {wins.length}
                    <span className="text-soft">/4</span>
                  </span>
                </Ring>
                <p className="text-soft">
                  {wins.includes("finish")
                    ? "You changed something. Make the new version."
                    : wins.length === 3
                      ? "One step left."
                      : "Ready when you are."}
                </p>
                {left > 0 && (
                  <Button className="text-sm" disabled={tooLong || importing} onClick={() => void start()}>
                    Make it now without the rest
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </section>
      {job.state === "failed" && <Notice tone="error">{job.message}</Notice>}
      {tooLong && (
        <Notice tone="error" action={<Button className="bg-white!" onClick={() => setStep("cut")}>Go to Cut</Button>}>
          Reels can be up to 3 minutes. Yours is {timecode(timeline.seconds)}.
        </Notice>
      )}
      <div className="mt-4 divide-y divide-rule border-y border-rule">
        <Row icon="film" label="Cover" detail={coverTitle(project)} onClick={() => setSheet("cover")} />
        <Row icon="text" label="Post text" detail={postText(project) || "Add a caption"} onClick={() => setSheet("post")} />
        {result && instagram.available && (
          <Row icon="share" label="Post to Instagram" detail={instagram.name ? `@${instagram.name}` : "Connect your account"} onClick={() => setSheet("instagram")} />
        )}
      </div>
      {result ? (
        <ActionBar>
          <DirectChat step="finish" />
          <Button size="lg" onClick={() => void startProject()}>
            <Icon name="plus" />
            Make another reel
          </Button>
        </ActionBar>
      ) : (
        <ActionBar>
          <DirectChat step="finish" disabled={job.state === "working"} />
          {job.state === "working" ? (
            <Button size="lg" onClick={cancel}>
              Cancel
            </Button>
          ) : (
            <Button variant="primary" size="lg" disabled={tooLong || importing || left > 0} onClick={() => void start()}>
              {left > 0 && <span className="spinner" />}
              {left > 0 ? `Animating, ${left} left` : "Make the video"}
            </Button>
          )}
        </ActionBar>
      )}
      <Dialog open={sheet === "cover"} title="Cover" onClose={() => setSheet(null)}>
        <CoverEditor />
      </Dialog>
      <Dialog open={sheet === "post"} title="Post text" onClose={() => setSheet(null)}>
        <PostEditor />
      </Dialog>
      {sheet === "instagram" && result && <InstagramSheet video={result.blob} close={() => setSheet(null)} />}
    </div>
  );
}
