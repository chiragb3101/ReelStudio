import { zoneOf } from "@/core/framing";
import type { Angle, Layout } from "@/core/types";

/** Where things go in the frame, as plain outlines on a 9:16 viewfinder. */
const GUIDES: Record<Angle, string> = {
  close: "M45 30c14 0 22 11 22 27S58 92 45 92 23 73 23 57s8-27 22-27zM4 150c2-26 14-36 30-40M86 150c-2-26-14-36-30-40",
  waist: "M45 34c8 0 13 6 13 15s-5 19-13 19-13-10-13-19 5-15 13-15zM12 150v-34c0-24 14-34 33-34s33 10 33 34v34",
  full: "M45 22a8 8 0 1 1 0 17 8 8 0 0 1 0-17zM30 86V56c0-8 6-11 15-11s15 3 15 11v30M36 60v76M54 60v76M45 92v44",
  side: "M50 34c9 0 15 6 15 16s-6 19-15 19c-7 0-11-4-12-9l-5-3 5-6c0-10 4-17 12-17zM28 150c0-40 6-62 24-66 16 0 24 18 24 66M26 44H10m6-6-6 6 6 6",
  shoulder: "M0 96c10-24 40-22 44 6 4 14 0 24 0 24M0 126c30-6 58 2 64 26M40 30h40v52H52",
  above: "M22 40h46a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5V45a5 5 0 0 1 5-5zM8 150l18-46M82 150l-18-46M30 56h30M30 67h20",
  detail: "M45 48a32 32 0 1 1 0 64 32 32 0 0 1 0-64zM10 40V24h16M80 40V24H64M10 120v16h16M80 120v16H64",
  walk: "M45 38c12 0 18 9 18 22s-7 28-18 28-18-15-18-28 6-22 18-22zM12 134c2-18 12-26 26-28M78 134c-2-18-12-26-26-28M14 146h18M40 146h10M58 146h18",
};

export function AngleGuide({ angle, className = "", dashed = false, bust = false }: { angle: Angle; className?: string; dashed?: boolean; /** Only head and shoulders, for a layout that shows no more. */ bust?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={bust ? "0 18 90 112" : "0 0 90 160"}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={dashed ? 1 : 2.5}
      strokeDasharray={dashed ? "3 3" : undefined}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={GUIDES[angle]} />
    </svg>
  );
}

/** Angles that show a face, whose guide has a head and shoulders to line up with. */
const FACES: readonly Angle[] = ["close", "waist", "full", "walk"];

/** The part of the take the reel will show, and where to be in it. The rest is dimmed. */
export function Framing({ angle, layout }: { angle: Angle; layout: Layout | undefined }) {
  const { top, bottom, clear } = zoneOf(layout);
  const bust = bottom - top < 0.7 && FACES.includes(angle);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 aspect-9/16 -translate-x-1/2 text-white/85">
      {top > 0 && <div className="absolute inset-x-0 top-0 bg-stage/50" style={{ height: `${top * 100}%` }} />}
      {bottom < 1 && <div className="absolute inset-x-0 bottom-0 bg-stage/50" style={{ height: `${(1 - bottom) * 100}%` }} />}
      {(top > 0 || bottom < 1) && (
        <div className="absolute inset-x-0 border-y border-dashed border-white/70" style={{ top: `${top * 100}%`, bottom: `${(1 - bottom) * 100}%` }} />
      )}
      <div className="absolute inset-x-0" style={{ top: `${(clear + 0.02) * 100}%`, bottom: `${(1 - bottom) * 100}%` }}>
        <AngleGuide angle={bust ? "close" : angle} bust={bust} dashed className="size-full" />
      </div>
    </div>
  );
}
