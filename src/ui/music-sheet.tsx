"use client";

import { useRef, useState } from "react";
import { importMusic } from "@/core/media";
import { TEMPO } from "@/core/synth";
import { MOODS, type Mood, type Music } from "@/core/types";
import { useStudio } from "@/state/studio";
import { useWorkshop } from "@/state/workshop";
import { SongSheet, useInstagram } from "./instagram-sheet";
import { Dialog, Notice, Row, Slider, Toggle, useErrorText } from "./kit";

export const MOOD_NAMES: Record<Mood, string> = { drive: "Driving", bright: "Bright", calm: "Calm", tense: "Tense", lofi: "Lo-fi" };

const NONE: Music = { mood: "bright", bpm: TEMPO.bright, prompt: "", clipId: null, volume: 0.5, off: true };

export function musicName(music: Music | null | undefined, name?: string): string {
  if (music?.song) return `${music.song.title}, on Instagram`;
  if (!music || music.off) return "None";
  return music.clipId ? (name ?? "Your track") : MOOD_NAMES[music.mood];
}

/** What plays under the voice. */
export function MusicSheet({ close }: { close: () => void }) {
  const { project, clips, composes, update, keepTrack } = useStudio();
  const { makeTrack, tracking } = useWorkshop();
  const music = project.music ?? NONE;
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const instagram = useInstagram();
  const track = music.clipId ? clips.get(music.clipId) : undefined;
  const tracks = [...new Set([...(music.tracks ?? []), ...(music.clipId ? [music.clipId] : [])])].flatMap((id) => clips.get(id) ?? []);
  const [picking, setPicking] = useState(false);
  /** The tracks stay with the reel when another is chosen, so nothing brought in is lost by a tap. */
  const kept = { tracks: tracks.map((t) => t.id) };
  const set = (patch: Partial<Music>) => update((p) => ({ music: { ...(p.music ?? NONE), ...patch } }));
  async function attempt(work: () => Promise<void>) {
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Dialog open title="Music" onClose={close}>
      <Toggle label="Play music" checked={!music.off} onChange={(on) => set({ off: !on, song: null })} />
      {!music.off && (
        <div className="mt-3 grid gap-4">
          <div role="group" aria-label="Mood" className="flex flex-wrap gap-2">
            {MOODS.map((mood) => (
              <button key={mood} type="button" aria-pressed={!track && mood === music.mood} className="chip" onClick={() => set({ mood, bpm: TEMPO[mood], clipId: null, ...kept })}>
                {MOOD_NAMES[mood]}
              </button>
            ))}
          </div>
          <Slider label="Volume" value={music.volume} min={0.1} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(volume) => set({ volume })} />
          <div>
            {tracks.map((t) => (
              <Row
                key={t.id}
                icon={t === track ? "check" : "play"}
                label={t.name}
                detail={t === track ? "Playing now" : "Use this one"}
                aria-pressed={t === track}
                onClick={() => set({ clipId: t === track ? null : t.id, ...kept })}
              />
            ))}
            {composes && (
              <Row
                icon="spark"
                label={tracking ? "Composing…" : "Compose a track for this reel"}
                detail="Made by AI, yours to use"
                disabled={tracking}
                onClick={() => void attempt(makeTrack)}
              />
            )}
            <Row icon="upload" label="Use my own track" detail="A song you have the rights to" onClick={() => input.current?.click()} />
          </div>
        </div>
      )}
      <input
        ref={input}
        hidden
        type="file"
        accept="audio/*,.mp3,.m4a,.wav"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void attempt(async () => keepTrack(project.id, await importMusic(file, file.name, project.id), true));
        }}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {instagram.available ? (
        <>
          <Row
            icon={music.song ? "check" : "share"}
            label={music.song ? music.song.title : "Trending on Instagram"}
            detail={music.song ? `${music.song.artist}. Instagram adds it when you post` : "Songs Instagram lets you post with"}
            onClick={() => setPicking(true)}
          />
          {picking && <SongSheet close={() => setPicking(false)} pick={(song) => set({ song, off: true })} />}
        </>
      ) : (
        <p className="mt-4 text-sm text-soft">Want a trending song? Instagram only allows those when you add them there, so turn music off here and pick it while posting.</p>
      )}
    </Dialog>
  );
}
