"use client";

import { useEffect, useRef, useState } from "react";
import { askAi } from "@/core/ai";
import { drawCover, loadFonts, type Picture } from "@/core/draw";
import { exportReel, type ExportResult } from "@/core/export";
import { grabFrame } from "@/core/media";
import { coverTitle, postText, projectTitle } from "@/core/project";
import { segmentAt, type Segment } from "@/core/timeline";
import { FPS, FRAME_H, FRAME_W, MAX_REEL_SECONDS, type CoverLayout, type Project } from "@/core/types";
import { useStudio } from "@/state/studio";
import { ActionBar, Button, Icon, Notice, Segmented, Slider, StepHead, timecode, useErrorText } from "./kit";

/** The last finished file, kept while the person steps back and forth without editing. */
let lastExport: { key: string; result: ExportResult } | null = null;
const exportKey = (p: Project) => JSON.stringify([p.id, p.shots, p.style]);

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
  const { project, clips } = useStudio();
  const key = exportKey(project);
  const [job, setJob] = useState<Job>({ state: "idle" });
  const [result, setResult] = useState<ExportResult | null>(() =>
    lastExport?.key === key ? lastExport.result : null,
  );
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
      lastExport = { key, result: done };
      setResult(done);
      setJob({ state: "idle" });
    } catch (e) {
      setJob(control.signal.aborted ? { state: "idle" } : { state: "failed", message: errorText(e) });
    } finally {
      void lock?.release().catch(() => undefined);
    }
  };
  return { job, result, start, cancel: () => abort.current?.abort() };
}

function Finished({ result, name }: { result: ExportResult; name: string }) {
  const video = useRef<HTMLVideoElement>(null);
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
    el.src = url;
    return () => {
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [result]);
  return (
    <div className="grid gap-3">
      <video ref={video} controls playsInline className="mx-auto aspect-9/16 max-h-[60dvh] rounded-sm bg-stage md:max-h-none md:w-full" />
      <p role="status" className="text-center font-mono text-sm text-soft">
        {result.width}×{result.height} · {timecode(result.seconds)} · {size(result.blob.size)}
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
  const wanted = `${clip?.id ?? "card"}:${time.toFixed(2)}`;

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void (async () => {
        const image = clip ? await grabFrame(clip.blob, time).catch(() => null) : null;
        if (live) {
          setPicture({ key: wanted, pic: image && { image, width: image.width, height: image.height } });
        }
      })();
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [clip, time, wanted]);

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
    <section aria-labelledby="cover-head" className="border border-rule bg-white p-4 md:p-5">
      <h2 id="cover-head" className="mb-4 font-display text-3xl font-bold">
        Cover
      </h2>
      <div className="grid gap-5 sm:grid-cols-[170px_minmax(0,1fr)]">
        <div className="mx-auto w-[170px]">
          <div className="relative">
            <canvas
              ref={canvas}
              width={FRAME_W}
              height={FRAME_H}
              role="img"
              aria-label={`Cover: ${title}`}
              className="w-full bg-stage"
            />
            <div aria-hidden="true" className="absolute inset-x-0 top-[12.5%] bottom-[12.5%] border-y border-dashed border-white mix-blend-difference" />
          </div>
          <p className="mt-1 text-xs text-soft">Your profile shows the part between the lines.</p>
        </div>
        <div className="grid content-start gap-4">
          <label className="text-sm font-semibold">
            Title
            <textarea
              rows={2}
              value={title}
              maxLength={120}
              onChange={(e) => set({ title: e.target.value })}
              className="mt-1 block w-full resize-none rounded-sm border border-rule p-3 text-base font-normal"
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
    </section>
  );
}

function PostEditor() {
  const { project, ai, update } = useStudio();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [before, setBefore] = useState<{ text: string | null } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const errorText = useErrorText();
  const text = postText(project);
  const script = project.shots.map((s) => s.line.trim().slice(0, 600)).filter(Boolean).slice(0, 20);

  const write = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { text: written } = await askAi({ task: "post", script, tone: project.tone });
      setBefore({ text: project.postText });
      update({ postText: written });
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNote({ tone: "info", text: "Copied." });
    } catch {
      field.current?.select();
      setNote({ tone: "info", text: "Selected. Press copy on your keyboard or in the menu." });
    }
  };

  return (
    <section aria-labelledby="post-head" className="border border-rule bg-white p-4 md:p-5">
      <h2 id="post-head" className="font-display text-3xl font-bold">
        Post text
      </h2>
      <label className="mt-1 block text-sm text-soft">
        {project.postText === null ? "Your script, ready to edit into a post." : "Paste this under your reel."}
        <textarea
          ref={field}
          rows={8}
          value={text}
          placeholder="What should people read under the video?"
          onChange={(e) => update({ postText: e.target.value })}
          className="mt-3 block w-full resize-y rounded-sm border border-rule p-3 text-base text-ink"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button disabled={!text.trim()} onClick={() => void copy()}>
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
        <span className={`ml-auto font-mono text-sm ${text.length > 2200 ? "text-rec" : "text-soft"}`}>
          {text.length} / 2200
        </span>
      </div>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </section>
  );
}

export function FinishStep() {
  const { project, timeline, setStep } = useStudio();
  const { job, result, start, cancel } = useExport();
  const segment = timeline.segments[0];
  const tooLong = timeline.seconds > MAX_REEL_SECONDS;

  if (!segment) {
    return (
      <>
        <StepHead title="Finish">Film or add at least one shot first.</StepHead>
        <Button variant="primary" onClick={() => setStep("shoot")}>
          <Icon name="back" />
          Shoot
        </Button>
      </>
    );
  }
  return (
    <>
      <StepHead title="Finish">Download the reel, then its cover and text.</StepHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_320px] md:gap-10">
        <section aria-label="Your video" className="md:order-2">
          {result ? (
            <Finished result={result} name={fileName(project, ".mp4")} />
          ) : (
            <div className="grid gap-4 rounded-sm bg-stage p-5 text-white md:aspect-9/16 md:content-between">
              <p className="font-mono text-sm">
                {timecode(timeline.seconds)} · {FRAME_W}×{FRAME_H}
              </p>
              {job.state === "working" ? (
                <div>
                  <p className="font-display text-7xl leading-none font-bold text-signal">
                    {Math.floor(job.fraction * 100)}%
                  </p>
                  <progress
                    aria-label="Making your video"
                    value={job.fraction}
                    max={1}
                    className="mt-3 h-2 w-full appearance-none bg-soft [&::-moz-progress-bar]:bg-signal [&::-webkit-progress-bar]:bg-soft [&::-webkit-progress-value]:bg-signal"
                  />
                  <p className="mt-3 text-sm">
                    Keep this tab open.
                    {job.left !== null && ` About ${Math.max(1, Math.round(job.left))}s left.`}
                  </p>
                </div>
              ) : (
                <div>
                  <p className="font-display text-5xl leading-[0.95] font-bold">Ready to make your video</p>
                  <p className="mt-3 text-sm">It’s made on this device. Nothing is uploaded.</p>
                </div>
              )}
              {job.state === "working" ? (
                <Button size="lg" onClick={cancel}>
                  Cancel
                </Button>
              ) : (
                <Button variant="primary" size="lg" disabled={tooLong} onClick={() => void start()}>
                  Make the video
                </Button>
              )}
            </div>
          )}
          {job.state === "failed" && <Notice tone="error">{job.message}</Notice>}
          {tooLong && (
            <Notice tone="error" action={<Button onClick={() => setStep("cut")}>Go to Cut</Button>}>
              Reels can be up to 3 minutes. Yours is {timecode(timeline.seconds)}.
            </Notice>
          )}
        </section>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          <CoverEditor />
          <PostEditor />
        </div>
      </div>
      <ActionBar>
        <Button variant="quiet" onClick={() => setStep("cut")}>
          <Icon name="back" />
          Cut
        </Button>
      </ActionBar>
    </>
  );
}
