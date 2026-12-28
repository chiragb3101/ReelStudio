"use client";

import { useEffect, useRef, useState } from "react";
import { askChallenge, copyVoice, deleteVoice, keepVoice, myVoice } from "@/core/ai";
import { CONSENT, PASSAGE, type Challenge } from "@/core/ai-contract";
import { clipSound, estimateCaptions } from "@/core/listen";
import { importRecording, UserError } from "@/core/media";
import { trimToSpeech } from "@/core/timeline";
import { VOICES, type MadeVoice, type Shot } from "@/core/types";
import { useStudio } from "@/state/studio";
import { Button, Dialog, Notice, Row, timecode, useErrorText } from "./kit";

export const VOICE_NAMES: Record<MadeVoice, string> = {
  mine: "Mine",
  sarah: "Sarah",
  george: "George",
  jessica: "Jessica",
  brian: "Brian",
};

function micError(e: unknown) {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Allow the microphone in your browser, then try again.";
  if (name === "NotFoundError") return "We couldn’t find a microphone. Connect one and try again.";
  return "We couldn’t use the microphone. Close other apps that use it and try again.";
}

/** Records sound only. The microphone is on just while recording. */
function useRecorder() {
  const [state, setState] = useState<"idle" | "opening" | "recording" | "done">("idle");
  const [take, setTake] = useState<Blob | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const [level, setLevel] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  async function start() {
    setError("");
    setTake(null);
    setSeconds(0);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setError("This browser can’t record sound. Use a recent browser over HTTPS.");
    }
    setState("opening");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      const source = stream;
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(source).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const rec = new MediaRecorder(source, { audioBitsPerSecond: 128_000 });
      const chunks: Blob[] = [];
      const began = performance.now();
      const timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((n, x) => n + x * x, 0) / samples.length);
        setLevel(Math.min(1, rms * 8));
        const s = (performance.now() - began) / 1000;
        setSeconds(s);
        if (s > 120 && rec.state === "recording") rec.stop();
      }, 100);
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        window.clearInterval(timer);
        source.getTracks().forEach((t) => t.stop());
        void context.close();
        if (!alive.current) return;
        setTake(new Blob(chunks, { type: rec.mimeType }));
        setState("done");
      };
      recorder.current = rec;
      rec.start();
      setState("recording");
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (!alive.current) return;
      setState("idle");
      setError(micError(e));
    }
  }
  return { state, take, seconds, error, level, start, stop: () => recorder.current?.stop() };
}

function Playback({ take }: { take: Blob }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const url = URL.createObjectURL(take);
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [take]);
  return <audio ref={ref} controls aria-label="Your recording" className="mt-6 w-full" />;
}

function RecordButton({ recorder }: { recorder: ReturnType<typeof useRecorder> }) {
  const on = recorder.state === "recording";
  return (
    <div className="mt-6 flex flex-col items-center gap-3">
      <meter value={recorder.level} aria-label="Microphone level" className={`h-2 w-24 ${on ? "" : "invisible"}`} min={0} max={1} />
      <button
        type="button"
        aria-label={on ? "Stop recording" : "Record"}
        disabled={recorder.state === "opening"}
        className="grid size-[76px] place-items-center rounded-full border-4 border-ink"
        onClick={() => (on ? recorder.stop() : void recorder.start())}
      >
        <span className={`bg-rec transition-all ${on ? "size-8 rounded-lg" : "size-[58px] rounded-full"}`} />
      </button>
      <span className="text-sm text-soft tabular-nums">{on ? timecode(recorder.seconds) : "Tap to record"}</span>
    </div>
  );
}

/** Say one line over a picture, a graphic or silent footage. */
export function SayIt({ shot, onDone, close }: { shot: Shot; onDone: () => void; close: () => void }) {
  const { peek, addMedia } = useStudio();
  const recorder = useRecorder();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const { take } = recorder;
  async function keep() {
    if (!take) return;
    setBusy(true);
    setError("");
    try {
      const { id } = peek();
      const clip = await importRecording(take, id);
      const { speech } = await clipSound(clip);
      if (!speech.length) throw new UserError("We couldn’t hear you in that one. Check your microphone and try again.");
      const { start, end } = trimToSpeech(speech, clip.duration);
      const words = (await estimateCaptions(clip, shot.line))?.words ?? [];
      await addMedia(
        id,
        shot.id,
        clip,
        { voice: { clipId: clip.id, words, line: shot.line, by: "me", start, end }, ...(shot.clipId ? { voiceOver: true } : {}) },
        (now) => now.line === shot.line,
      );
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Dialog open title="Say it" onClose={close}>
      <p className="font-display text-[28px] leading-9 font-bold wrap-anywhere">{shot.line}</p>
      {take ? <Playback take={take} /> : <RecordButton recorder={recorder} />}
      {(error || recorder.error) && <Notice tone="error">{error || recorder.error}</Notice>}
      {take && (
        <div className="mt-6 flex gap-3 *:flex-1">
          <Button size="lg" disabled={busy} onClick={() => void recorder.start()}>
            Again
          </Button>
          <Button variant="primary" size="lg" busy={busy} onClick={() => void keep()}>
            Use it
          </Button>
        </div>
      )}
    </Dialog>
  );
}

/** Who reads the lines the person does not say themselves. */
export function PickVoice({ onPick, close }: { onPick: (voice: MadeVoice) => void; close: () => void }) {
  const { copiesVoices, ai } = useStudio();
  const [mine, setMine] = useState(myVoice);
  const [copying, setCopying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  if (copying) {
    return (
      <CopyVoice
        close={() => setCopying(false)}
        onDone={() => {
          setMine(myVoice());
          onPick("mine");
        }}
      />
    );
  }
  return (
    <Dialog open title="Read it for me" onClose={close}>
      <p className="mb-2 text-soft">For the lines you haven’t said yourself.</p>
      {copiesVoices && (
        <Row
          icon="mic"
          label={mine ? "My voice" : "Copy my voice"}
          detail={mine ? "Your own copy" : "Read for a minute, once"}
          onClick={() => {
            // A copy may have finished after its screen was closed.
            const now = myVoice();
            if (now) onPick("mine");
            else setCopying(true);
          }}
        />
      )}
      {ai && VOICES.map((v) => <Row key={v} icon="play" label={VOICE_NAMES[v]} onClick={() => onPick(v)} />)}
      {copiesVoices && mine && (
        <Row
          icon="trash"
          label={deleting ? "Deleting…" : "Delete the copy of my voice"}
          danger
          disabled={deleting}
          onClick={async () => {
            if (!window.confirm("Delete the copy of your voice? Lines already read stay in your reels.")) return;
            setDeleting(true);
            setError("");
            try {
              await deleteVoice(mine);
              setMine(null);
            } catch (e) {
              setError(errorText(e));
            }
            setDeleting(false);
          }}
        />
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Dialog>
  );
}

/** Copies the person's own voice, after they say aloud that they agree. */
export function CopyVoice({ onDone, close }: { onDone: () => void; close: () => void }) {
  const recorder = useRecorder();
  const [read, setRead] = useState<Challenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    const control = new AbortController();
    abort.current = control;
    askChallenge(control.signal).then(setRead, (e: unknown) => {
      if (!control.signal.aborted) setError(errorText(e));
    });
    return () => control.abort();
  }, [errorText]);
  const { take, seconds } = recorder;
  const short = !!take && seconds < 20;
  async function copy() {
    if (!take || !read || !abort.current) return;
    const { signal } = abort.current;
    setBusy(true);
    setError("");
    try {
      // Seen through even if this is closed meanwhile, or the copy could never be deleted from here.
      const voice = await copyVoice(take, read);
      if (!keepVoice(voice)) {
        await deleteVoice(voice);
        throw new UserError("This browser won’t store anything, so your voice copy was deleted again. Record your lines instead.");
      }
      if (!signal.aborted) onDone();
    } catch (e) {
      if (signal.aborted) return;
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Dialog open title="Copy my voice" onClose={close}>
      <p className="text-sm text-soft">
        Only your own voice. Read this aloud, somewhere quiet. The recording goes to ElevenLabs, which keeps the copy until you
        delete it.
      </p>
      {read && (
        <div className="mt-4 max-h-[34dvh] overflow-y-auto rounded-2xl bg-mist p-5 text-lg leading-8" tabIndex={0} role="region" aria-label="Text to read">
          <p className="font-semibold">{CONSENT}</p>
          <p className="mt-2 font-semibold">Today’s words are {read.words.split(" ").join(", ")}.</p>
          <p className="mt-2">{PASSAGE}</p>
        </div>
      )}
      {read && (take ? <Playback take={take} /> : <RecordButton recorder={recorder} />)}
      {short && <Notice tone="error">That was a bit short. Read the whole text.</Notice>}
      {(error || recorder.error) && <Notice tone="error">{error || recorder.error}</Notice>}
      {take && (
        <div className="mt-6 flex gap-3 *:flex-1">
          <Button size="lg" disabled={busy} onClick={() => void recorder.start()}>
            Again
          </Button>
          {!short && (
            <Button variant="primary" size="lg" busy={busy} onClick={() => void copy()}>
              Copy it
            </Button>
          )}
        </div>
      )}
    </Dialog>
  );
}
