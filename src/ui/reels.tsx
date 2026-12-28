"use client";

import { useEffect, useState } from "react";
import { projectTitle } from "@/core/project";
import type { Project } from "@/core/types";
import { useStudio } from "@/state/studio";
import { Button, Dialog, Icon, IconButton, Notice, Row, Toggle, useErrorText } from "./kit";
import { PlanSheet } from "./plan-sheet";
import { ProfileRow } from "./profile-sheet";
import { Logo, Ring } from "./ring";
import { finishedReels, milestone, play, setSound, soundOn } from "./trophies";

/** Every reel on this device, and what belongs to the person rather than to one reel. */
function Reels({ onOpened, beside = false }: { onOpened: () => void; /** Next to a step, which has the main button. */ beside?: boolean }) {
  const { listProjects, deleteProject, startProject, openProject, project, saveState, session } = useStudio();
  const [list, setList] = useState<Project[]>();
  const [deleting, setDeleting] = useState<Project>();
  const [error, setError] = useState("");
  const [planning, setPlanning] = useState(false);
  const [sound, toggleSound] = useState(soundOn);
  const errorText = useErrorText();
  const count = finishedReels().length;
  const { next } = milestone(count);
  const saving = saveState === "saving";
  useEffect(() => {
    // Read again once a save has landed, so a new reel and the latest order appear.
    if (saving) return;
    let live = true;
    listProjects().then(
      (all) => live && setList(all),
      () => {
        if (!live) return;
        setList([]);
        setError("This browser won’t let us keep reels on this device. Private browsing can cause that.");
      },
    );
    return () => {
      live = false;
    };
  }, [listProjects, saving, session]);
  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant={beside ? "secondary" : "primary"} size="lg" className="w-full" onClick={() => void startProject().then(onOpened)}>
        New reel
      </Button>
      <div className="mt-1">
        <Row icon="share" label="Announce an app" onClick={() => void startProject({ launch: true }).then(onOpened)} />
      </div>
      {!list?.length && !error && <p className="my-4 text-center text-soft">{list ? "Your saved reels will appear here." : "Loading…"}</p>}
      <ul aria-label="Saved reels" className="mt-1 border-t border-rule pt-1">
        {list?.map((saved) => {
          const open = saved.id === project.id;
          // The open one is shown as it is now, not as it was last saved.
          const p = open ? project : saved;
          return (
            <li key={p.id} className={`group relative flex items-center rounded-2xl ${open ? "bg-mist" : ""}`}>
              <button
                aria-current={open ? "true" : undefined}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2.5 text-left"
                onClick={async () => {
                  try {
                    if (!open) await openProject(p.id);
                    onOpened();
                  } catch (e) {
                    setError(errorText(e));
                  }
                }}
              >
                <Ring done={p.wins ?? []} width={14} className="size-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{projectTitle(p)}</span>
                  <span className="block text-sm text-soft">{open ? "Open now" : new Date(p.updatedAt).toLocaleDateString()}</span>
                </span>
              </button>
              <IconButton
                className={`text-soft ${beside ? "absolute! right-1 bg-mist! opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : ""}`}
                label={`Delete ${projectTitle(p)}`}
                onClick={() => setDeleting(p)}
              >
                <Icon name="trash" />
              </IconButton>
            </li>
          );
        })}
      </ul>
      {count > 0 && (
        <p className="mt-3 text-sm text-soft">
          {count} finished. {next - count} more to reach {next}.
        </p>
      )}
      <div className="mt-2 border-t border-rule pt-2">
        <ProfileRow />
        <Row icon="spark" label="Your own AI plan" detail="Claude or ChatGPT" onClick={() => setPlanning(true)} />
        {planning && <PlanSheet close={() => setPlanning(false)} />}
        <Toggle
          label="Sounds"
          checked={sound}
          onChange={(on) => {
            setSound(on);
            toggleSound(on);
            play("pop");
          }}
        />
      </div>
      {deleting && (
        <Dialog open title="Delete reel?" onClose={() => setDeleting(undefined)}>
          <p className="wrap-anywhere">“{projectTitle(deleting)}” and its footage will be deleted from this device.</p>
          <div className="mt-5 flex gap-3 *:flex-1">
            <Button onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await deleteProject(deleting.id);
                  setList(list?.filter((p) => p.id !== deleting.id));
                } catch (e) {
                  setError(errorText(e));
                }
                setDeleting(undefined);
              }}
            >
              Delete reel
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** On a phone, a sheet. */
export function ReelsSheet({ close }: { close: () => void }) {
  return (
    <Dialog open title="My reels" onClose={close}>
      <Reels onOpened={close} />
    </Dialog>
  );
}

/** Where there is room, always there, like the list of chats next to a chat. */
export function Sidebar() {
  return (
    <aside aria-label="My reels" className="sticky top-0 h-dvh overflow-y-auto border-r border-rule px-4 pt-6 pb-4 text-[15px]">
      <div className="mb-6 px-2">
        <Logo />
        <span className="sr-only">ReelStudio</span>
      </div>
      <Reels beside onOpened={() => undefined} />
    </aside>
  );
}

const WIDE = "(min-width: 1024px)";
/** For useSyncExternalStore, so only one of the two lists exists at a time. */
export const onWide = (listener: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
export const isWide = () => matchMedia(WIDE).matches;
