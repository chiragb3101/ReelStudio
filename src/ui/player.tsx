"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Player, type PlayerState } from "@/core/player";
import { FPS } from "@/core/types";
import { useStudio } from "@/state/studio";
import { Icon, timecode, useErrorText } from "./kit";

const IDLE: PlayerState = { playing: false, loading: false, frame: 0 };

/** Playback state lives outside React so 30 updates a second only re-render what reads them. */
class Channel {
  state = IDLE;
  player: Player | null = null;
  private listeners = new Set<() => void>();
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  attach(player: Player): () => void {
    this.player = player;
    return () => {
      this.player = null;
      player.destroy();
    };
  }
  push = (state: PlayerState) => {
    this.state = state;
    this.listeners.forEach((l) => l());
  };
}

export function usePlayback() {
  return useState(() => new Channel())[0];
}
export type Playback = ReturnType<typeof usePlayback>;

export function usePlayhead<T>(playback: Playback, pick: (s: PlayerState) => T): T {
  const get = () => pick(playback.state);
  return useSyncExternalStore(playback.subscribe, get, () => pick(IDLE));
}

export function Monitor({ playback }: { playback: Playback }) {
  const { project, clips, timeline } = useStudio();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const playing = usePlayhead(playback, (s) => s.playing);
  const loading = usePlayhead(playback, (s) => s.loading);
  const muted = usePlayhead(playback, (s) => s.muted);
  const second = usePlayhead(playback, (s) => Math.floor(s.frame / FPS));
  const { style } = project;

  useEffect(() => {
    if (!canvas.current) return;
    return playback.attach(new Player(canvas.current, playback.push));
  }, [playback]);
  useEffect(() => {
    playback.player?.load(timeline, clips, style);
  }, [playback, timeline, clips, style]);

  const toggle = useCallback(() => {
    const { player } = playback;
    if (!player) return;
    setError("");
    if (player.state.playing) player.pause();
    else player.play().catch((e: unknown) => setError(errorText(e)));
  }, [playback, errorText]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || el.closest("input,textarea,select,button,a,dialog,[role=slider]")) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <div>
      <div className="relative mx-auto aspect-9/16 h-[34dvh] min-h-44 overflow-hidden rounded-3xl bg-stage shadow-[0_10px_30px_#17150f40] md:h-auto md:w-full md:rounded-[36px]">
        <canvas ref={canvas} className="size-full" aria-label="Your reel" role="img" />
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="absolute inset-0 grid place-items-center"
        >
          {!playing && (
            <span className="grid size-16 place-items-center rounded-full bg-signal text-ink ring-4 ring-ink">
              <Icon name="play" size={26} />
            </span>
          )}
          {loading && (
            <span className="rounded-full bg-stage p-3 text-white">
              <span className="spinner block" role="img" aria-label="Loading" />
            </span>
          )}
        </button>
        <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-stage/75 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
          {timecode(second)} / {timecode(timeline.seconds)}
        </span>
      </div>

      {muted && !error && (
        <p role="alert" className="mt-1 text-center text-sm font-semibold text-[#8f1c17]">
          The sound of one shot wouldn’t load. Try replacing that video.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-center text-sm font-semibold text-[#8f1c17]">
          {error}
        </p>
      )}
    </div>
  );
}
