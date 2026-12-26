"use client";

import { useEffect, useRef, useState } from "react";
import { clipSound } from "@/core/listen";
import { waveform } from "@/core/media";
import { MIN_SEGMENT_SECONDS } from "@/core/timeline";
import type { Clip, Shot } from "@/core/types";

const BARS = 90;
type Edge = "start" | "end";

/** Waveform around the chosen part of a clip, with a handle at each end. */
export function Trim({
  clip,
  shot,
  onChange,
}: {
  clip: Clip;
  shot: Shot;
  onChange: (patch: { trimStart: number } | { trimEnd: number }, edge: Edge) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  // The view stays put while a handle moves, and re-centres when it is let go.
  const around = () => ({
    from: Math.max(0, shot.trimStart - 2),
    to: Math.min(clip.duration, shot.trimEnd + 2),
  });
  const [view, setView] = useState(around);
  const [bars, setBars] = useState<number[]>([]);
  const [dragging, setDragging] = useState<Edge | null>(null);
  const span = Math.max(0.1, view.to - view.from);

  useEffect(() => {
    let live = true;
    clipSound(clip)
      .then(({ samples, sampleRate }) => {
        if (!live) return;
        const part = samples.subarray(
          Math.floor(view.from * sampleRate),
          Math.floor(view.to * sampleRate),
        );
        setBars(part.length ? waveform(part, BARS) : []);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [clip, view]);

  const move = (edge: Edge, to: number) => {
    const t = Math.round(to * 100) / 100;
    if (edge === "start") {
      onChange({ trimStart: Math.max(0, Math.min(t, shot.trimEnd - MIN_SEGMENT_SECONDS)) }, edge);
    } else {
      onChange(
        { trimEnd: Math.min(clip.duration, Math.max(t, shot.trimStart + MIN_SEGMENT_SECONDS)) },
        edge,
      );
    }
  };
  const at = (t: number) => `${Math.min(100, Math.max(0, ((t - view.from) / span) * 100))}%`;

  const handle = (edge: Edge) => {
    const value = edge === "start" ? shot.trimStart : shot.trimEnd;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={edge === "start" ? "Shot starts at" : "Shot ends at"}
        aria-valuemin={0}
        aria-valuemax={Math.round(clip.duration * 10) / 10}
        aria-valuenow={Math.round(value * 10) / 10}
        aria-valuetext={`${value.toFixed(1)} seconds`}
        className="absolute inset-y-0 z-10 w-11 -translate-x-1/2 cursor-ew-resize touch-none"
        style={{ left: at(value) }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(edge);
        }}
        onPointerMove={(e) => {
          if (dragging !== edge || !track.current) return;
          const box = track.current.getBoundingClientRect();
          move(edge, view.from + ((e.clientX - box.left) / box.width) * span);
        }}
        onPointerUp={() => {
          setDragging(null);
          setView(around());
        }}
        onPointerCancel={() => setDragging(null)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1 }[e.key];
          if (!step) return;
          e.preventDefault();
          move(edge, value + step);
        }}
        onBlur={() => setView(around())}
      >
        <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 rounded-full bg-ink">
          <span className="absolute top-1/2 left-1/2 h-5 w-0.5 -translate-1/2 bg-signal" />
        </span>
      </div>
    );
  };

  return (
    <div>
      <div className="mb-2 flex justify-between text-sm">
        <span className="font-semibold">Trim</span>
        <span className="font-semibold tabular-nums">{(shot.trimEnd - shot.trimStart).toFixed(1)}s</span>
      </div>
      <div className="px-2">
        <div ref={track} className="relative h-18 rounded-2xl bg-mist">
          <div
            className="absolute inset-y-0 rounded-2xl bg-signal"
            style={{ left: at(shot.trimStart), right: `calc(100% - ${at(shot.trimEnd)})` }}
          />
          <svg
            viewBox={`0 0 ${BARS} 100`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 size-full fill-ink"
          >
            {bars.map((b, i) => {
              const h = Math.max(2, b * 80);
              return <rect key={i} x={i + 0.2} width={0.6} rx={0.3} y={50 - h / 2} height={h} />;
            })}
          </svg>
          {handle("start")}
          {handle("end")}
        </div>
      </div>
    </div>
  );
}
