"use client";

import { useEffect, useRef, useState } from "react";
import { askAi } from "@/core/ai";
import type { AiResult } from "@/core/ai-contract";
import { UserError } from "@/core/media";
import { contactSheets, takeStills } from "@/core/still";
import { clipSound } from "@/core/listen";
import { countWords } from "@/core/project";
import type { Clip, Project, Shot } from "@/core/types";
import { useStudio } from "@/state/studio";
import { useWorkshop } from "@/state/workshop";
import { Button, Dialog, Icon, Notice, useErrorText } from "./kit";

type Review = AiResult<"review">;
/** The last review, while the reel it was about is unchanged. */
let last: { of: Project["shots"]; review: Review } | null = null;

/** An editor's look at the whole cut, with a way to act on every note. */
export function ReviewSheet({ close, onRetake }: { close: () => void; onRetake: (shotId: string) => void }) {
  const { project, clips, timeline, updateShot } = useStudio();
  const { remake } = useWorkshop();
  const [asked] = useState({ project, clips, timeline });
  const [review, setReview] = useState<Review | null>(last?.of === project.shots ? last.review : null);
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const reviewed = !!review;
  useEffect(() => {
    if (reviewed) return;
    const control = new AbortController();
    const { segments, seconds } = asked.timeline;
    const shown = segments.slice(0, 20);
    void (async () => {
      const frames = await contactSheets(shown, asked.project, asked.clips, control.signal);
      const { music, language: lang } = asked.project;
      const made = await askAi(
        {
          task: "review", lang, seconds, music: !!music && !music.off, frames,
          shots: shown.map((s) => ({
            line: s.shot.line.slice(0, 600),
            kind: s.kind === "clip" ? `filmed${s.layout ? `, animation ${s.layout}` : ""}` : s.kind === "scene" ? "animation" : "text card",
            seconds: s.frames / 30,
            visual: (s.shot.visual ?? "").slice(0, 1200),
          })),
        },
        control.signal,
      );
      last = { of: asked.project.shots, review: made };
      if (!control.signal.aborted) setReview(made);
    })().catch((e: unknown) => {
      if (!control.signal.aborted) setError(errorText(e));
    });
    return () => control.abort();
  }, [asked, reviewed, errorText]);

  const notes = review?.notes.slice(0, 4) ?? [];
  function act(i: number) {
    const note = notes[i];
    const shot = asked.timeline.segments[note.shot - 1]?.shot;
    if (!shot) return;
    setDone((d) => new Set(d).add(i));
    if (note.fix === "retake") onRetake(shot.id);
    // The voice of a changed line is offered again in Cut.
    else if (note.fix === "line") updateShot(shot.id, { line: note.ask.trim(), planned: note.ask.trim() });
    else
      remake(shot.id, note.ask).catch((e: unknown) => {
        setError(errorText(e));
        setDone((d) => new Set([...d].filter((x) => x !== i)));
      });
  }
  /** A line somebody said themselves cannot be changed without filming it again. */
  const canDo = (i: number) => {
    const { fix, ask, shot } = notes[i];
    const at = asked.timeline.segments[shot - 1]?.shot;
    if (!at || fix === "none") return null;
    if (fix === "retake") return at.role === "camera" || at.clipId ? "Film again" : null;
    if (!ask.trim()) return null;
    if (fix === "line") return at.clipId || at.voice?.by === "me" ? null : "Use this line";
    return at.art ? "Fix it" : null;
  };
  return (
    <Dialog open title="Editor’s notes" onClose={close}>
      {!review && !error && (
        <p role="status" className="flex items-center gap-3 py-6">
          <span className="spinner" />
          Watching your reel…
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {review && (
        <>
          <p className="text-lg leading-7 font-semibold wrap-anywhere">{review.verdict}</p>
          <ul className="mt-2">
            {notes.map((n, i) => {
              const label = canDo(i);
              return (
                <li key={i} className="border-b border-rule py-4 last:border-0">
                  <p className="wrap-anywhere">
                    <span className="block text-sm text-soft">Shot {n.shot}</span>
                    {n.problem}
                  </p>
                  {n.fix === "line" && label && <p className="mt-1 font-semibold wrap-anywhere">“{n.ask}”</p>}
                  {n.fix === "retake" && n.ask && <p className="mt-1 text-sm text-soft wrap-anywhere">{n.ask}</p>}
                  {done.has(i) ? (
                    <p className="mt-2 flex min-h-11 items-center gap-2 text-sm">
                      <Icon name="check" />
                      {n.fix === "scene" ? "On it. It appears in your cut when it is ready." : "Done"}
                    </p>
                  ) : (
                    label && (
                      <Button className="mt-2 text-sm" onClick={() => act(i)}>
                        {label}
                      </Button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
          <Button variant="primary" size="lg" className="mt-4 w-full" onClick={close}>
            Back to the cut
          </Button>
        </>
      )}
      <p className="mt-4 text-sm text-soft">Small still pictures of the reel are sent to the AI for this. The video is not.</p>
    </Dialog>
  );
}

/** What can be measured on this device without asking anybody. */
async function measure(clip: Clip, shot: Shot, light: number, first: boolean): Promise<string[]> {
  const { samples, sampleRate, speech } = await clipSound(clip);
  const facts: string[] = [];
  const seconds = shot.trimEnd - shot.trimStart;
  if (light < 0.18) facts.push("the picture is very dark");
  if (light > 0.85) facts.push("the picture is very bright");
  if (!speech.length) facts.push("no speech was found");
  else {
    let sum = 0;
    let n = 0;
    for (const r of speech) for (let i = Math.floor(r.start * sampleRate); i < r.end * sampleRate; i++, n++) sum += (samples[i] ?? 0) ** 2;
    const loud = 20 * Math.log10(Math.sqrt(sum / Math.max(1, n)) || 1e-5);
    if (loud < -38) facts.push("the voice is very quiet");
    const pace = countWords(shot.line) / Math.max(0.5, speech.reduce((t, r) => t + r.end - r.start, 0));
    if (pace > 4.2) facts.push("spoken very fast");
    if (pace < 1.5) facts.push("spoken slowly");
    if (speech[0].start - shot.trimStart > (first ? 0.5 : 0.8)) facts.push(`starts talking after ${(speech[0].start - shot.trimStart).toFixed(1)} s`);
  }
  if (seconds > 14) facts.push("a long take for one line");
  return facts;
}

/** Has the take in a shot looked at. A few stills of it go to the AI, never the video. */
export async function judge(shot: Shot, clip: Clip, first: boolean, lang: string, signal?: AbortSignal): Promise<NonNullable<Shot["coached"]>> {
  const before = shot.coached;
  const takes = (before?.takes ?? 0) + 1;
  const { frames, light } = await takeStills(clip, shot.trimStart, shot.trimEnd);
  if (!frames.length) throw new UserError("That take couldn’t be opened.");
  const heard = shot.captions?.source === "heard" ? shot.captions.words.map((w) => w.text).join(" ").slice(0, 1500) : "";
  const { score, verdict, good, fix } = await askAi(
    {
      task: "coach", lang, first, heard, frames, line: shot.line.trim().slice(0, 600), direction: shot.direction.slice(0, 600),
      angle: shot.angle ?? "close", take: Math.min(99, takes), before: before ? `Score ${before.score}. ${before.fix}`.slice(0, 300) : "",
      seconds: shot.trimEnd - shot.trimStart, facts: await measure(clip, shot, light, first),
    },
    signal,
  );
  return { clipId: clip.id, takes, score, verdict, good, fix };
}

/** A director's word on one take. */
export function CoachSheet({ shot, clip, close, onRetake }: { shot: Shot; clip: Clip; close: () => void; onRetake: () => void }) {
  const { project, updateShot } = useStudio();
  const past = shot.coached;
  // A take that was looked at already is not sent, and paid for, again.
  const [advice, setAdvice] = useState<Shot["coached"] | null>(past?.clipId === clip.id ? past : null);
  const [before] = useState(past?.clipId === clip.id ? undefined : past);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const asked = useRef({ shot, clip, first: project.shots[0]?.id === shot.id, lang: project.language, known: !!advice, before });
  useEffect(() => {
    if (asked.current.known) return;
    const control = new AbortController();
    const { shot, clip, first, lang, before } = asked.current;
    judge({ ...shot, ...(before ? { coached: before } : {}) }, clip, first, lang, control.signal).then(
      (coached) => {
        if (control.signal.aborted) return;
        setAdvice(coached);
        updateShot(shot.id, (now) => (now.clipId === clip.id ? { coached } : {}));
      },
      (e: unknown) => {
        if (!control.signal.aborted) setError(errorText(e));
      },
    );
    return () => control.abort();
  }, [errorText, updateShot]);
  return (
    <Dialog open title={advice ? (advice.verdict === "keep" ? "Keep it" : "One more take") : "Your take"} onClose={close}>
      {!advice && !error && (
        <p role="status" className="flex items-center gap-3 py-6">
          <span className="spinner" />
          Watching your take…
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {advice && (
        <>
          <p className="mb-4 flex items-baseline gap-3">
            <span className="font-display text-5xl font-bold tabular-nums">{advice.score}</span>
            <span className="text-soft">
              out of 10{before && before.score !== advice.score && `, ${advice.score > before.score ? "up" : "down"} from ${before.score}`}
            </span>
          </p>
          <p className="flex gap-3 wrap-anywhere">
            <Icon name="check" className="mt-1 shrink-0" />
            {advice.good}
          </p>
          {advice.fix && (
            <p className="mt-3 flex gap-3 wrap-anywhere">
              <Icon name="arrow" className="mt-1 shrink-0" />
              {advice.fix}
            </p>
          )}
          <div className="mt-6 flex gap-3 *:flex-1">
            <Button size="lg" variant={advice.verdict === "again" ? "primary" : "secondary"} onClick={onRetake}>
              Film again
            </Button>
            <Button size="lg" variant={advice.verdict === "keep" ? "primary" : "secondary"} onClick={close}>
              Keep it
            </Button>
          </div>
        </>
      )}
      <p className="mt-4 text-sm text-soft">Four still pictures of the take are sent to the AI for this. The video is not.</p>
    </Dialog>
  );
}
