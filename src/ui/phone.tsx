"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { UserError } from "@/core/media";
import { joinComputer, pairCode, type PhoneLine, type PhoneShot, type Phase } from "@/core/pair";
import { Camera } from "./camera";
import { ActionBar, Button, Icon, Notice, StepHead, useErrorText } from "./kit";
import { Logo } from "./ring";

/** The phone's part of a reel that is open on a computer: its shots, and a camera for them. */
export function Phone() {
  const [line, setLine] = useState<PhoneLine>();
  const [shots, setShots] = useState<PhoneShot[]>([]);
  const [filming, setFilming] = useState("");
  const [notes, setNotes] = useState<Record<string, { score: number; again: boolean }>>({});
  const [note, setNote] = useState("");
  const [lost, setLost] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const press = useRef<(() => void) | null>(null);
  /** Resolved when the computer says it has the take. */
  const sending = useRef<{ id: string; done: () => void; failed: (e: Error) => void } | null>(null);

  useEffect(() => {
    const control = new AbortController();
    let open: PhoneLine | undefined;
    void (async () => {
      const code = pairCode.safeParse(location.hash.slice(1));
      if (!code.success) throw new UserError("Open ReelStudio on your computer, choose “Film with your phone”, and scan the code there.");
      const line = await joinComputer(code.data, control.signal);
      if (control.signal.aborted) return line.close();
      open = line;
      line.listen((m) => {
        if (m.t === "reel") setShots(m.shots);
        else if (m.t === "press") press.current?.();
        else if (m.t === "note") {
          setNote(m.text);
          setNotes((n) => ({ ...n, [m.id]: { score: m.score, again: m.again } }));
        } else if (sending.current?.id === m.id) {
          const { done, failed } = sending.current;
          sending.current = null;
          if (m.t === "got") done();
          else failed(new UserError(m.why));
        }
      });
      line.onClose = () => {
        setLost(true);
        sending.current?.failed(new UserError("The connection to your computer was lost. Save the take to this phone, then scan the new code."));
        sending.current = null;
      };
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
  }, [errorText]);

  // A phone that goes to sleep drops the connection.
  useEffect(() => {
    if (!line) return;
    let lock: WakeLockSentinel | undefined;
    const hold = () => {
      if (!document.hidden) void navigator.wakeLock?.request("screen").then((l) => (lock = l), () => undefined);
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => undefined);
    };
  }, [line]);

  const tell = useCallback((phase: Phase) => line?.send({ t: "at", id: filming, phase }), [line, filming]);
  const listenForPress = useCallback((act: () => void) => {
    press.current = act;
    return () => {
      press.current = null;
    };
  }, []);
  async function send(id: string, file: Blob) {
    if (!line?.open) throw new UserError("The connection to your computer was lost. Save the take to this phone, then scan the new code.");
    const arrived = new Promise<void>((done, failed) => {
      sending.current = { id, done, failed };
    });
    arrived.catch(() => undefined);
    line.send({ t: "file", id, type: file.type || "video/mp4", size: file.size });
    await line.sendBytes(file);
    await arrived;
    const i = shots.findIndex((s) => s.id === id);
    const next = [...shots.slice(i + 1), ...shots.slice(0, i)].find((s) => !s.filmed);
    setFilming(next?.id ?? "");
    if (!next) line.send({ t: "at", id: "", phase: "list" });
  }

  const active = shots.find((s) => s.id === filming);
  const waiting = shots.find((s) => !s.filmed);
  const filmed = shots.filter((s) => s.filmed).length;
  return (
    <main className="flex min-h-dvh flex-col pt-[calc(24px+env(safe-area-inset-top))]">
      <div className="page">
        <div className="mb-6">
          <Logo />
        </div>
        {error || lost ? (
          <>
            <StepHead title={lost ? "Disconnected" : "Not connected"} />
            <Notice tone="error">{error || "Your computer is out of reach. Scan the new code on its screen to go on."}</Notice>
          </>
        ) : !line || !shots.length ? (
          <>
            <StepHead title="Connecting…" />
            <p role="status" className="flex items-center gap-3 text-soft">
              <span className="spinner" />
              Finding your computer
            </p>
          </>
        ) : (
          <>
            <StepHead title={waiting ? "Your shots" : "All filmed"} aside={`${filmed} of ${shots.length}`}>
              {waiting ? "Your lines show here and on your computer." : "Every take is on your computer. Go on there."}
            </StepHead>
            <ol className="divide-y divide-rule">
              {shots.map((s) => (
                <li key={s.id}>
                  <button type="button" className="flex min-h-16 w-full items-center gap-4 py-3 text-left" onClick={() => setFilming(s.id)}>
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${s.filmed ? "bg-ink text-white" : "bg-mist"}`}>
                      {s.filmed ? <Icon name="check" size={16} /> : s.n}
                    </span>
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {s.line}
                      {notes[s.id] && (
                        <span className="block text-sm text-soft">
                          {notes[s.id].score} out of 10{notes[s.id].again && ". Worth one more take"}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {waiting && (
              <ActionBar>
                <Button variant="primary" size="lg" onClick={() => setFilming(waiting.id)}>
                  <span aria-hidden="true" className="size-3 rounded-full bg-rec" />
                  {filmed ? "Go on filming" : "Start filming"}
                </Button>
              </ActionBar>
            )}
          </>
        )}
      </div>
      {active && (
        <Camera
          shot={active}
          n={active.n}
          note={note}
          close={() => {
            setFilming("");
            line?.send({ t: "at", id: "", phase: "list" });
          }}
          useTake={(file) => send(active.id, file)}
          onPhase={tell}
          onRemote={listenForPress}
        />
      )}
    </main>
  );
}
