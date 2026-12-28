"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ANGLE_INFO } from "@/core/angles";
import { openCutter } from "@/core/cutout";
import { hintFor, type Hint } from "@/core/framing";
import type { Phase } from "@/core/pair";
import type { Shot } from "@/core/types";
import { Framing } from "./angle";
import { Button, Icon, IconButton, timecode, useBackGuard, useErrorText } from "./kit";

const formats = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
];
function cameraError(e: unknown) {
  switch (e instanceof Error ? e.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return "Allow camera and microphone access in your browser, or upload a video.";
    case "NotFoundError":
      return "We couldn’t find a camera or microphone. Connect both or upload a video.";
    case "NotReadableError":
    case "AbortError":
      return "Your camera or microphone may be in use. Close other camera apps and try again.";
    default:
      return "We couldn’t start the camera. Try again or upload a video.";
  }
}
interface CameraProps {
  shot: Pick<Shot, "id" | "line" | "direction" | "role" | "angle" | "layout">;
  n: number;
  close: () => void;
  /** Not there when this is only the camera of a reel that is open somewhere else. */
  upload?: () => void;
  useTake: (file: Blob) => Promise<void>;
  /** Something said about the take before. */
  note?: string;
  onPhase?: (phase: Phase) => void;
  /** Lets another device press the record button. */
  onRemote?: (press: () => void) => () => void;
}

/** Looks through the camera about once a second and says what to change. Nothing leaves the device. */
function useHint(video: RefObject<HTMLVideoElement | null>, shot: CameraProps["shot"], on: boolean): Hint | null {
  const [hint, setHint] = useState<Hint | null>(null);
  const angle = shot.role === "camera" ? shot.angle : undefined;
  const { layout } = shot;
  const look = on && !!angle && !ANGLE_INFO[angle].rear;
  useEffect(() => {
    if (!look) return;
    let live = true;
    let timer = 0;
    let last = "";
    void openCutter().then((cutter) => {
      const see = () => {
        const el = video.current;
        if (!live || !cutter || !el) return;
        try {
          if (el.videoWidth) {
            const { figure, light } = cutter.find({ image: el, width: el.videoWidth, height: el.videoHeight });
            const next = hintFor(figure, light, angle, layout);
            // Said only when seen twice, so that it does not flicker.
            if (next.text === last) setHint((now) => (now?.text === next.text ? now : next));
            last = next.text;
          }
        } catch (e) {
          // Only a help: filming goes on without it.
          console.warn("framing:", e);
          return;
        }
        timer = window.setTimeout(see, 700);
      };
      see();
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
      setHint(null);
    };
  }, [video, look, angle, layout]);
  return look ? hint : null;
}

export function Camera({ shot, n, close, upload, useTake: saveTake, note, onPhase, onRemote }: CameraProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const live = useRef<HTMLVideoElement>(null);
  const playback = useRef<HTMLVideoElement>(null);
  const meter = useRef<HTMLMeterElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const heard = useRef(false);
  const angle = shot.role === "camera" ? shot.angle : undefined;
  const [front, setFront] = useState(!(angle && ANGLE_INFO[angle].rear));
  const [attempt, retry] = useState(0);
  const [phase, setPhase] = useState<
    "opening" | "ready" | "countdown" | "recording" | "processing" | "review" | "saving" | "failed"
  >("opening");
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [silent, setSilent] = useState(false);
  const [take, setTake] = useState<Blob>();
  const errorText = useErrorText();
  const review = phase === "review" || phase === "saving";
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let animation = 0;
    function stop() {
      closed = true;
      window.clearInterval(timer.current);
      timer.current = undefined;
      const rec = recorder.current;
      recorder.current = null;
      if (rec && rec.state !== "inactive") rec.stop();
      cancelAnimationFrame(animation);
      stream?.getTracks().forEach((t) => t.stop());
      void audio.current?.close();
      audio.current = null;
    }
    function fail(message: string) {
      if (closed) return;
      stop();
      setError(message);
      setPhase("failed");
    }
    function hide() {
      if (document.hidden && timer.current !== undefined)
        fail("Recording stopped when you left this tab. Record the line again or upload a video.");
    }
    async function open() {
      if (!navigator.mediaDevices?.getUserMedia)
        return fail(
          "Camera access needs a secure connection. Open this page over HTTPS or upload a video.",
        );
      if (typeof MediaRecorder === "undefined")
        return fail("This browser can’t record video. Use a recent browser or upload a video.");
      try {
        const source = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: front ? "user" : "environment" },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
            frameRate: { ideal: 30 },
          },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (closed) {
          source.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = source;
        for (const track of source.getTracks())
          track.onended = () =>
            fail(
              "The camera or microphone disconnected. Reconnect it and try again, or upload a video.",
            );
        const video = live.current;
        if (!video) return;
        video.srcObject = source;
        video.style.transform =
          (source.getVideoTracks()[0].getSettings().facingMode ??
            (front ? "user" : "environment")) === "user"
            ? "scaleX(-1)"
            : "none";
        await video.play();
        if (closed) return;
        const context = new AudioContext();
        audio.current = context;
        const analyser = context.createAnalyser();
        context.createMediaStreamSource(source).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        function measure() {
          analyser.getFloatTimeDomainData(samples);
          let sum = 0;
          for (const x of samples) sum += x * x;
          const rms = Math.sqrt(sum / samples.length);
          if (rms > 0.003) heard.current = true;
          if (meter.current) meter.current.value = Math.min(1, rms * 8);
          animation = requestAnimationFrame(measure);
        }
        measure();
        setPhase("ready");
      } catch (e) {
        fail(cameraError(e));
      }
    }
    document.addEventListener("visibilitychange", hide);
    void open();
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [front, attempt]);
  useEffect(() => {
    const video = playback.current;
    if (!take || !video) return;
    const url = URL.createObjectURL(take);
    video.src = url;
    void video.play().catch(() => undefined);
    return () => {
      video.pause();
      URL.revokeObjectURL(url);
    };
  }, [take]);

  function start() {
    window.clearInterval(timer.current);
    timer.current = undefined;
    const stream = live.current?.srcObject;
    if (!(stream instanceof MediaStream)) return;
    try {
      const mimeType = formats.find((type) => MediaRecorder.isTypeSupported(type));
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
      const chunks: Blob[] = [];
      recorder.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onerror = () => {
        if (recorder.current !== rec) return;
        window.clearInterval(timer.current);
        timer.current = undefined;
        recorder.current = null;
        setError("Recording failed. Try again or upload a video.");
        setPhase("failed");
      };
      rec.onstop = () => {
        if (recorder.current !== rec) return;
        window.clearInterval(timer.current);
        timer.current = undefined;
        recorder.current = null;
        setTake(new Blob(chunks, { type: rec.mimeType }));
        setPhase("review");
      };
      heard.current = false;
      rec.start();
      setElapsed(0);
      setPhase("recording");
      const began = performance.now();
      timer.current = window.setInterval(() => {
        const seconds = (performance.now() - began) / 1000;
        setElapsed(Math.floor(seconds));
        if (seconds >= 2 && !heard.current) setSilent(true);
      }, 200);
    } catch {
      recorder.current = null;
      setError("This device couldn’t record the take. Try again or upload a video.");
      setPhase("failed");
    }
  }
  function countdown() {
    void audio.current?.resume();
    setCount(3);
    setPhase("countdown");
    let left = 3;
    timer.current = window.setInterval(() => {
      if (--left === 0) start();
      else setCount(left);
    }, 1000);
  }
  function press() {
    if (phase === "ready") countdown();
    else if (phase === "recording") {
      setPhase("processing");
      recorder.current?.stop();
    }
  }
  const hint = useHint(live, shot, phase === "ready");
  const tellPhase = useRef(onPhase);
  const pressed = useRef(press);
  useEffect(() => {
    tellPhase.current = onPhase;
    pressed.current = press;
  });
  useEffect(() => onRemote?.(() => pressed.current()), [onRemote]);
  useEffect(() => tellPhase.current?.(phase), [phase, shot.id]);
  function exit() {
    if (phase === "saving") return;
    if (
      (phase === "recording" || phase === "review") &&
      !window.confirm(upload ? "Discard this take and return to your shots? You can upload a video there." : "Discard this take?")
    )
      return;
    close();
  }
  useBackGuard(exit);
  const atRisk = phase === "recording" || phase === "review" || phase === "saving";
  useEffect(() => {
    if (!atRisk) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);
  function reset() {
    setTake(undefined);
    setSilent(false);
    setError("");
    setPhase("ready");
  }
  async function accept() {
    if (!take) return;
    playback.current?.pause();
    setPhase("saving");
    setError("");
    try {
      await saveTake(take);
      reset();
    } catch (e) {
      setPhase("review");
      setError(errorText(e));
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Camera"
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-stage text-white"
    >
      <div className="relative mx-auto flex h-full w-full max-w-[max(56.25dvh,390px)] flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <video
          aria-label="Live preview"
          ref={live}
          muted
          playsInline
          className={`absolute inset-0 size-full object-cover ${review ? "invisible" : ""}`}
        />
        <video
          aria-label="Your take"
          ref={playback}
          controls
          playsInline
          className={`absolute inset-x-0 top-[9%] h-[72%] w-full rounded-3xl object-contain ${review ? "" : "invisible"}`}
        />
        {angle && (phase === "ready" || phase === "countdown") && <Framing key={shot.id} angle={angle} layout={shot.layout} />}
        <div className="relative bg-gradient-to-b from-stage/85 via-stage/60 to-transparent pb-10">
          <div className="flex min-h-14 items-center justify-between pr-3 pl-6">
            <span className="text-sm">Shot {n}</span>
            <span role="status" className="font-semibold tabular-nums">
              {phase === "opening"
                ? "Opening camera…"
                : phase === "recording"
                  ? `REC  ${timecode(elapsed)}`
                  : review
                    ? "Review take"
                    : ""}
            </span>
            <IconButton label="Close camera" disabled={phase === "saving"} onClick={exit}>
              <Icon name="close" size={23} />
            </IconButton>
          </div>
          {!review && (
            <div
              key={shot.id}
              className="max-h-[30dvh] overflow-y-auto px-6 text-center wrap-anywhere"
            >
              <p className="font-display text-[28px] leading-9 font-bold">{shot.line}</p>
              {(angle || shot.direction) && (
                <p className="mt-2 text-sm text-signal">
                  {[angle && `${ANGLE_INFO[angle].name}.`, shot.direction].filter(Boolean).join(" ")}
                </p>
              )}
            </div>
          )}
        </div>
        {phase === "countdown" && (
          <div
            key={count}
            role="status"
            className="relative self-center grid size-32 animate-pop place-items-center rounded-full bg-signal font-display text-7xl font-bold text-ink"
          >
            {count}
          </div>
        )}
        <div className="relative bg-gradient-to-t from-stage/85 via-stage/60 to-transparent p-6 pt-12">
          {silent && (
            <p role="alert" className="mb-2 text-center text-signal">
              We can’t hear you. Check your microphone.
            </p>
          )}
          {error && (
            <p role="alert" className="mb-3 text-center">
              {error}
            </p>
          )}
          {phase === "failed" ? (
            <div className="flex justify-center gap-3">
              <Button
                onClick={() => {
                  setError("");
                  setSilent(false);
                  setPhase("opening");
                  retry((x) => x + 1);
                }}
              >
                Try again
              </Button>
              {upload && (
                <Button variant="primary" onClick={upload}>
                  Upload
                </Button>
              )}
            </div>
          ) : review ? (
            <div className="flex flex-wrap justify-center gap-3">
              {error && upload && <Button onClick={upload}>Upload</Button>}
              {error && !upload && take && (
                <Button
                  onClick={() => {
                    const url = URL.createObjectURL(take);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `Shot ${n}.${take.type.includes("mp4") ? "mp4" : "webm"}`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 60_000);
                  }}
                >
                  Save to this phone
                </Button>
              )}
              <Button size="lg" disabled={phase === "saving"} onClick={reset}>
                Again
              </Button>
              <Button variant="primary" size="lg" busy={phase === "saving"} onClick={accept}>
                <Icon name="check" />
                Use take
              </Button>
            </div>
          ) : (
            <>
              {note && (phase === "ready" || phase === "opening") && (
                <p role="status" className="mb-3 text-center text-sm">
                  {note}
                </p>
              )}
              {hint && (
                <p role="status" className={`mx-auto mb-3 w-fit rounded-full px-4 py-1.5 text-sm font-semibold ${hint.ok ? "bg-white text-ink" : "bg-signal text-ink"}`}>
                  {hint.text}
                </p>
              )}
              <div className="mb-4 flex justify-center">
                <label htmlFor="mic" className="sr-only">
                  Microphone level
                </label>
                <meter ref={meter} id="mic" className="h-2 w-24" min={0} max={1} />
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center justify-items-center">
                {phase === "countdown" ? (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      window.clearInterval(timer.current);
                      timer.current = undefined;
                      setPhase("ready");
                    }}
                  >
                    Cancel
                  </Button>
                ) : !upload ? (
                  <span />
                ) : (
                  <Button
                    className="px-2"
                    variant="quiet"
                    disabled={phase === "recording"}
                    onClick={upload}
                  >
                    Upload
                  </Button>
                )}
                {phase === "countdown" ? (
                  <Button size="lg" variant="primary" onClick={start}>
                    Skip countdown
                  </Button>
                ) : (
                  <button
                    aria-label={phase === "recording" ? "Stop recording" : "Record"}
                    disabled={phase !== "recording" && phase !== "ready"}
                    className="grid size-[76px] place-items-center rounded-full border-4 border-white"
                    onClick={press}
                  >
                    <span
                      className={`bg-rec transition-all ${phase === "recording" ? "size-8 rounded-lg" : "size-[58px] rounded-full"}`}
                    />
                  </button>
                )}
                <IconButton
                  label="Flip camera"
                  disabled={phase !== "ready"}
                  onClick={() => {
                    setPhase("opening");
                    setFront(!front);
                  }}
                >
                  <Icon name="flip" size={26} />
                </IconButton>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
