"use client";

import { useState, useSyncExternalStore } from "react";
import { keepProfile, onProfile, PROFILE_FIELD, profileText, readProfile, type Profile } from "@/core/profile";
import { Button, Dialog, Notice, Row } from "./kit";

const FIELDS: { key: keyof Profile; label: string; hint: string }[] = [
  { key: "name", label: "Your name", hint: "Asha" },
  { key: "does", label: "What you do", hint: "I build small apps on my own" },
  { key: "viewers", label: "Who watches you", hint: "People who want to start building" },
  { key: "voice", label: "How you talk", hint: "Dry, short sentences, says “honestly” a lot" },
  { key: "next", label: "What viewers should do", hint: "Try the app, link in bio" },
];

/** What every script can know about the person, told once. */
function ProfileSheet({ close }: { close: () => void }) {
  const [draft, setDraft] = useState(() => readProfile(profileText()));
  const [failed, setFailed] = useState(false);
  return (
    <Dialog open title="About you" onClose={close}>
      <p className="-mt-2 mb-4 text-soft">Every script knows this, so it isn’t asked again. Kept on this device, and sent to the AI when it writes.</p>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (keepProfile(draft)) close();
          else setFailed(true);
        }}
      >
        {FIELDS.map(({ key, label, hint }) => (
          <label key={key} className="block text-sm text-soft">
            {label}
            <input
              className="field mt-1"
              autoComplete={key === "name" ? "given-name" : "off"}
              maxLength={PROFILE_FIELD}
              placeholder={hint}
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        {failed && <Notice tone="error">This browser won’t store anything. Private browsing can cause that.</Notice>}
        <Button type="submit" variant="primary" size="lg">
          Save
        </Button>
      </form>
    </Dialog>
  );
}

export function ProfileRow() {
  const profile = readProfile(useSyncExternalStore(onProfile, profileText, () => ""));
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row icon="person" label={profile.name.trim() || "About you"} detail="So scripts sound like you" onClick={() => setOpen(true)} />
      {open && <ProfileSheet close={() => setOpen(false)} />}
    </>
  );
}
