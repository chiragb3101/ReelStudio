"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { askStatus, connect, disconnect, post, trending } from "@/core/instagram";
import type { InstagramSong, InstagramStatus } from "@/core/instagram-contract";
import { wholePost } from "@/core/project";
import type { Music } from "@/core/types";
import { useStudio } from "@/state/studio";
import { Button, Dialog, Icon, Notice, Row, useErrorText } from "./kit";

const UNKNOWN: InstagramStatus = { available: false, name: null };
let status = UNKNOWN;
let asked = false;
const listeners = new Set<() => void>();
function know(next: InstagramStatus) {
  status = next;
  for (const tell of listeners) tell();
}

/** Whether this server can post, and to whom. Asked once; not available when it cannot be asked. */
export function useInstagram(): InstagramStatus {
  useEffect(() => {
    if (asked) return;
    asked = true;
    askStatus().then(know, () => (asked = false));
  }, []);
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => status,
    () => UNKNOWN,
  );
}

function Connect() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorText = useErrorText();
  return (
    <>
      <p className="text-soft">You need a business or creator account linked to a Facebook Page. It’s a free switch in Instagram’s settings.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <Button
        variant="primary"
        size="lg"
        className="mt-6 w-full"
        busy={busy}
        onClick={() => {
          setError("");
          setBusy(true);
          connect()
            .then(know, (e: unknown) => setError(errorText(e)))
            .finally(() => setBusy(false));
        }}
      >
        Connect Instagram
      </Button>
    </>
  );
}

/** Songs that may be used in a post, trending ones first. */
export function SongSheet({ close, pick }: { close: () => void; pick: (song: NonNullable<Music["song"]>) => void }) {
  const { name } = useInstagram();
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ search: string; songs: InstagramSong[]; error: string } | null>(null);
  const errorText = useErrorText();
  const explain = useRef(errorText);
  const wanted = search.trim();
  useEffect(() => {
    if (!name) return;
    const control = new AbortController();
    const timer = setTimeout(() => {
      trending(wanted, control.signal).then(
        (songs) => setFound({ search: wanted, songs, error: "" }),
        (e: unknown) => control.signal.aborted || setFound({ search: wanted, songs: [], error: explain.current(e) }),
      );
    }, wanted ? 400 : 0);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [name, wanted]);
  const waiting = found?.search !== wanted;
  return (
    <Dialog open title="Songs on Instagram" onClose={close}>
      {!name ? (
        <Connect />
      ) : (
        <>
          <label className="block text-sm text-soft">
            Search
            <input className="field mt-2" type="search" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <p className="mt-4 text-sm text-soft">{wanted ? "Results" : "Trending now"}. The song isn’t in the file; Instagram plays it under your voice in the post.</p>
          <div aria-live="polite" aria-busy={waiting} className="mt-2 max-h-[46dvh] overflow-y-auto">
            {waiting && <span className="spinner my-6 block" role="status" aria-label="Looking for songs" />}
            {!waiting && found.error && <Notice tone="error">{found.error}</Notice>}
            {!waiting && !found.error && !found.songs.length && <p className="py-4 text-soft">Nothing found. Try another name.</p>}
            {!waiting &&
              found.songs.map((s) => (
                <div key={s.id} className="flex items-center gap-2">
                  <Row
                    icon="music"
                    label={s.title}
                    detail={s.artist || "Unknown artist"}
                    onClick={() => {
                      pick({ id: s.id, title: s.title, artist: s.artist });
                      close();
                    }}
                  />
                  {s.link && (
                    <a href={s.link} target="_blank" rel="noreferrer" aria-label={`Listen to ${s.title} on Instagram`} className="grid size-11 shrink-0 place-items-center">
                      <Icon name="play" />
                    </a>
                  )}
                </div>
              ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

type Sending = { state: "ready" } | { state: "sending"; sent: number | null } | { state: "done"; link: string | null };

export function InstagramSheet({ video, close }: { video: Blob; close: () => void }) {
  const { project } = useStudio();
  const { name } = useInstagram();
  const [job, setJob] = useState<Sending>({ state: "ready" });
  const [error, setError] = useState("");
  const errorText = useErrorText();
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const { song } = project.music ?? {};
  const caption = wholePost(project);

  async function send() {
    const control = new AbortController();
    stop.current = control;
    setError("");
    try {
      const link = await post(video, caption, song?.id ?? null, control.signal, (sent) => setJob({ state: "sending", sent }));
      setJob({ state: "done", link });
    } catch (e) {
      if (control.signal.aborted) return;
      setJob({ state: "ready" });
      setError(errorText(e));
      // It may have been signed out meanwhile.
      askStatus().then(know, () => undefined);
    }
  }
  return (
    <Dialog open title={job.state === "done" ? "It’s live" : "Post to Instagram"} onClose={close}>
      {!name ? (
        <Connect />
      ) : job.state === "done" ? (
        <>
          <p>Your reel is on @{name}.</p>
          {job.link && (
            <a href={job.link} target="_blank" rel="noreferrer" className="mt-4 block font-semibold underline">
              See it on Instagram
            </a>
          )}
          <Button variant="primary" size="lg" className="mt-6 w-full" onClick={close}>
            Done
          </Button>
        </>
      ) : (
        <>
          <dl className="grid gap-4">
            <div>
              <dt className="text-sm text-soft">Account</dt>
              <dd>@{name}</dd>
            </div>
            <div>
              <dt className="text-sm text-soft">Text</dt>
              <dd className="line-clamp-4 whitespace-pre-line">{caption || "None"}</dd>
            </div>
            {song && (
              <div>
                <dt className="text-sm text-soft">Song</dt>
                <dd>
                  {song.title}, {song.artist}
                </dd>
              </div>
            )}
          </dl>
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="primary" size="lg" className="mt-6 w-full" busy={job.state === "sending"} onClick={() => void send()}>
            {job.state === "ready" ? "Post it now" : job.sent === null ? "Instagram is preparing it…" : `Sending, ${Math.round(job.sent * 100)}%`}
          </Button>
          {job.state === "ready" && (
            <Button variant="quiet" className="mt-2 w-full" onClick={() => void disconnect().then(know, (e: unknown) => setError(errorText(e)))}>
              Disconnect @{name}
            </Button>
          )}
        </>
      )}
    </Dialog>
  );
}
