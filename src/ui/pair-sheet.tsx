"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { encode } from "uqr";
import { UserError } from "@/core/media";
import { awaitPhone, pairing, type ComputerLine, type PhoneShot, type Phase, type ToPhone } from "@/core/pair";
import { isFilmed } from "@/core/project";
import type { Project, Shot } from "@/core/types";
import { useStudio } from "@/state/studio";
import { Button, Dialog, Icon, IconButton, Notice, Toggle, useBackGuard, useErrorText } from "./kit";
import { judge } from "./review-sheet";

function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { ecc: "M", border: 2 });
    return { size, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("") };
  }, [text]);
  return (
    <svg role="img" aria-label="Code to scan with your phone" viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-64" shapeRendering="crispEdges">
      <path d={path} fill="currentColor" />
    </svg>
  );
}

/** The shots somebody films, as the phone needs them. */
const forPhone = (p: Project): PhoneShot[] =>
  p.shots.flatMap((s, i) =>
    s.line.trim() && (!s.role || s.role === "camera")
      ? [{ id: s.id, n: i + 1, line: s.line, direction: s.direction, filmed: isFilmed(s), ...(s.role ? { role: s.role } : {}), ...(s.angle ? { angle: s.angle } : {}), ...(s.layout ? { layout: s.layout } : {}) }]
      : [],
  );

const DOING: Partial<Record<Phase, string>> = {
  opening: "Camera opening…",
  countdown: "Get ready…",
  recording: "Recording",
  processing: "Take ready to check on your phone",
  review: "Check the take on your phone",
  saving: "Bringing the take over…",
  failed: "The phone’s camera has a problem",
};

/** While the phone films: the line, large enough to read from where they stand. */
function Prompter({ line, add, close }: { line: ComputerLine; add: (s: Shot, file: Blob) => Promise<boolean>; close: () => void }) {
  const { project, peek, clips, updateShot, ai } = useStudio();
  const [at, setAt] = useState<{ id: string; phase: Phase }>({ id: "", phase: "list" });
  const [scoring, setScoring] = useState(false);
  const [note, setNote] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const shots = forPhone(project);
  const shot = shots.find((s) => s.id === at.id) ?? shots.find((s) => !s.filmed) ?? shots[0];
  const next = shots[shots.indexOf(shot) + 1];
  useBackGuard(close);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  const latest = useRef({ add, clips, scoring, ai });
  useEffect(() => {
    latest.current = { add, clips, scoring, ai };
  });
  const told = JSON.stringify(shots);
  useEffect(() => line.send({ t: "reel", shots: JSON.parse(told) as PhoneShot[] }), [line, told]);
  useEffect(() => {
    const say = (m: ToPhone) => line.send(m);
    async function receive(id: string, file: Blob) {
      const target = peek().shots.find((s) => s.id === id);
      if (!target) return say({ t: "refused", id, why: "That shot is no longer in the reel." });
      try {
        await latest.current.add(target, file);
      } catch (e) {
        return say({ t: "refused", id, why: e instanceof UserError ? e.message : "That take couldn’t be added. Try again." });
      }
      say({ t: "got", id });
      if (!latest.current.scoring || !latest.current.ai) return;
      const { shots, language } = peek();
      const now = shots.find((s) => s.id === id);
      // The clip only reaches this render's map after it is stored, so wait for that.
      await new Promise((r) => setTimeout(r, 100));
      const clip = now?.clipId ? latest.current.clips.get(now.clipId) : undefined;
      if (!now || !clip) return;
      try {
        const coached = await judge(now, clip, shots[0]?.id === id, language);
        updateShot(id, (s) => (s.clipId === clip.id ? { coached } : {}));
        const n = shots.indexOf(now) + 1;
        const text = `Shot ${n}: ${coached.score} out of 10. ${coached.verdict === "again" && coached.fix ? coached.fix : coached.good}`;
        setNote(text);
        say({ t: "note", id, score: coached.score, again: coached.verdict === "again", text });
      } catch (e) {
        console.warn("score:", e);
        setNote("That take couldn’t be scored. It is in your reel all the same.");
      }
    }
    const stop = line.takeFiles((id, file) => void receive(id, file));
    const off = line.listen((m) => {
      if (m.t === "at") setAt({ id: m.id, phase: m.phase });
    });
    return () => {
      stop();
      off();
    };
  }, [line, peek, updateShot]);

  const recording = at.phase === "recording";
  const filmed = shots.filter((s) => s.filmed).length;
  return (
    <dialog
      ref={dialog}
      aria-label="Prompter"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-stage text-white"
    >
      <div className="mx-auto flex h-full max-w-6xl flex-col p-8">
        <div className="flex items-center justify-between gap-4">
          <span className="tabular-nums">
            {filmed} of {shots.length} filmed
          </span>
          <span role="status" className="flex items-center gap-2 font-semibold">
            {recording && <span aria-hidden="true" className="size-3 rounded-full bg-rec" />}
            {DOING[at.phase] ?? (at.phase === "ready" ? "Ready when you are" : "Pick a shot on your phone")}
          </span>
          <IconButton label="Close the prompter" onClick={close}>
            <Icon name="close" size={23} />
          </IconButton>
        </div>
        <div className="flex min-h-0 grow flex-col justify-center gap-10 overflow-y-auto py-6 text-center">
          <p className="font-display text-[clamp(40px,6.5vw,104px)] leading-[1.15] font-bold wrap-anywhere">{shot?.line}</p>
          {next && !recording && <p className="text-2xl text-white/60 wrap-anywhere">Next: {next.line}</p>}
        </div>
        {note && <p role="status" className="mb-4 text-center text-signal">{note}</p>}
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          <Button variant="primary" size="lg" disabled={at.phase !== "ready" && !recording} onClick={() => line.send({ t: "press" })}>
            {recording ? "Stop" : "Record"}
          </Button>
          {ai && (
            <div className="w-72">
              <Toggle label="Score my takes" checked={scoring} onChange={setScoring} />
              <p className="text-sm text-white/60">Four stills of each take go to the AI. The video doesn’t.</p>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Makes a phone the camera: a code to scan, then this screen becomes the prompter. */
export function PairSheet({ add, close }: { add: (s: Shot, file: Blob) => Promise<boolean>; close: () => void }) {
  const [address, setAddress] = useState("");
  const [copied, setCopied] = useState("");
  const [line, setLine] = useState<ComputerLine>();
  const [round, setRound] = useState(0);
  const [lost, setLost] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  useEffect(() => {
    const control = new AbortController();
    let open: ComputerLine | undefined;
    void (async () => {
      const state = await pairing(control.signal);
      if (!state.available) throw new UserError("Phones can’t be connected on this copy of ReelStudio. Record here, or film with your phone and upload the video.");
      const line = await awaitPhone(state, setAddress, control.signal);
      if (control.signal.aborted) return line.close();
      open = line;
      line.onClose = () => {
        setLine(undefined);
        setAddress("");
        setLost(true);
        setRound((n) => n + 1);
      };
      setLost(false);
      setLine(line);
    })().catch((e: unknown) => {
      if (!control.signal.aborted) setError(errorText(e));
    });
    return () => {
      control.abort();
      if (!open) return;
      open.onClose = null;
      open.close();
    };
  }, [round, errorText]);
  if (line) return <Prompter line={line} add={add} close={close} />;
  return (
    <Dialog open title="Film with your phone" onClose={close}>
      {error ? (
        <>
          <Notice tone="error">{error}</Notice>
          <Button
            size="lg"
            className="mt-4 w-full"
            onClick={() => {
              setError("");
              setAddress("");
              setRound((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </>
      ) : (
        <>
          {lost && <Notice tone="info">Your phone disconnected. Scan again to go on. Takes that arrived are safe.</Notice>}
          <p className="-mt-2 mb-4 text-soft">Scan this with your phone’s camera. The phone films, this screen shows your lines, and takes land here by themselves.</p>
          {address ? (
            <>
              <QrCode text={address} />
              <Button variant="quiet" className="mx-auto mt-2 flex" onClick={() => void navigator.clipboard.writeText(address).then(() => setCopied(address), () => undefined)}>
                <Icon name={copied === address ? "check" : "copy"} />
                {copied === address ? "Copied" : "Copy the link instead"}
              </Button>
            </>
          ) : (
            <p role="status" className="grid min-h-64 place-content-center">
              <span className="spinner" />
              <span className="sr-only">Making a code…</span>
            </p>
          )}
          <p className="mt-2 text-center text-sm text-soft">Both on the same Wi-Fi works best. Keep this open.</p>
        </>
      )}
    </Dialog>
  );
}
