"use client";

import { useCallback, useEffect, useState } from "react";
import { call } from "@/core/ai";
import type { KeyName } from "@/core/desktop";
import { PLAN_NAMES, plansState, type Plan, type PlansState } from "@/core/plans";
import { useStudio } from "@/state/studio";
import { Button, Dialog, Notice, Row, useErrorText } from "./kit";

const COMMAND = "git clone https://github.com/chiragb3101/ReelStudio && cd ReelStudio && npm install && npm run local";
const PROGRAMS: Record<Plan, { name: string; url: string }> = {
  claude: { name: "Claude Code", url: "https://code.claude.com/docs/en/setup" },
  chatgpt: { name: "Codex", url: "https://learn.chatgpt.com/codex" },
};
const ask = (body?: { do: "use" | "signIn"; plan: Plan }) =>
  call("/api/plan", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}, plansState);

const ACCOUNTS: Record<KeyName, { name: string; gives: string; url: string }> = {
  elevenlabs: { name: "ElevenLabs", gives: "Voices, and a copy of your own", url: "https://elevenlabs.io/app/settings/api-keys" },
  openrouter: { name: "OpenRouter", gives: "Pictures and composed music", url: "https://openrouter.ai/keys" },
};

/** Adds, replaces or removes the key of one account, in the Mac app. */
function KeySheet({ name, saved, close }: { name: KeyName; saved: boolean; close: (changed: boolean) => void }) {
  const { gives, url, ...account } = ACCOUNTS[name];
  const [value, setValue] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const save = async (key: string) => {
    setWorking(true);
    const wrong = await window.desktop?.saveKey(name, key).catch(() => "That didn’t work. Close ReelStudio, open it and try again.");
    setWorking(false);
    if (wrong) setError(wrong);
    else close(true);
  };
  return (
    <Dialog open title={account.name} onClose={() => close(false)}>
      <p className="-mt-2 mb-4 text-soft">
        {gives}, on your own account.{" "}
        <a className="font-semibold text-ink underline" href={url} target="_blank" rel="noreferrer">
          Get a key
        </a>
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(value);
        }}
      >
        <label className="block text-sm text-soft">
          {saved ? "New key" : "Key"}
          <input className="field mt-2" type="password" autoComplete="off" spellCheck={false} maxLength={500} value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" size="lg" className="mt-4 w-full" variant="primary" disabled={working || !value.trim()}>
          {working ? "Checking…" : "Save key"}
        </Button>
      </form>
      {saved && <Row icon="trash" label="Remove key" danger disabled={working} onClick={() => void save("")} />}
    </Dialog>
  );
}

/** Whose subscription writes the scripts and animations. */
export function PlanSheet({ close }: { close: () => void }) {
  const { checkAi } = useStudio();
  const [state, setState] = useState<PlansState>();
  const [waiting, setWaiting] = useState<Plan>();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState<KeyName[]>();
  const [adding, setAdding] = useState<KeyName>();
  const errorText = useErrorText();
  useEffect(() => {
    void window.desktop?.keys().then(setKeys);
  }, []);

  const load = useCallback(async (now: Promise<PlansState>) => {
    try {
      setState(await now);
      setError("");
      checkAi();
    } catch (e) {
      setError(errorText(e));
    }
  }, [checkAi, errorText]);
  useEffect(() => {
    // State is only set once the answer is in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(ask());
  }, [load]);
  const signingIn = !!waiting && !state?.plans.some((p) => p.id === waiting && p.signedIn);
  useEffect(() => {
    if (!signingIn) return;
    const timer = setInterval(() => void load(ask()), 3000);
    return () => clearInterval(timer);
  }, [signingIn, load]);

  return (
    <Dialog open title="Your own AI plan" onClose={close}>
      {!state && !error && <span className="spinner my-6 block" role="status" aria-label="Looking for your plans" />}
      {state?.local && (
        <>
          <p className="-mt-2 mb-3 text-soft">Scripts, shot lists and animations are written on a plan you already pay for.</p>
          <div className="divide-y divide-rule border-y border-rule">
            {state.plans.map(({ id, installed, signedIn }) => (
              <Row
                key={id}
                icon={state.using === id ? "check" : signedIn ? "spark" : installed ? "arrow" : "download"}
                label={PLAN_NAMES[id]}
                detail={
                  state.using === id
                    ? "In use"
                    : signedIn
                      ? "Use this one"
                      : !installed
                        ? `Install ${PROGRAMS[id].name}, then come back`
                        : signingIn && waiting === id
                          ? "Finish signing in in the page that opened"
                          : "Sign in"
                }
                aria-pressed={state.using === id}
                onClick={() => {
                  if (!installed) return void window.open(PROGRAMS[id].url, "_blank", "noopener");
                  if (!signedIn) setWaiting(id);
                  void load(ask({ do: signedIn ? "use" : "signIn", plan: id }));
                }}
              />
            ))}
            {keys &&
              (["elevenlabs", "openrouter"] as const).map((name) => (
                <Row
                  key={name}
                  icon={keys.includes(name) ? "check" : "plus"}
                  label={ACCOUNTS[name].name}
                  detail={keys.includes(name) ? "Key saved" : ACCOUNTS[name].gives}
                  onClick={() => setAdding(name)}
                />
              ))}
          </div>
          {adding && (
            <KeySheet
              name={adding}
              saved={!!keys?.includes(adding)}
              close={(changed) => {
                setAdding(undefined);
                if (!changed) return;
                void window.desktop?.keys().then(setKeys);
                checkAi();
              }}
            />
          )}
        </>
      )}
      {state && !state.local && (
        <>
          <p className="-mt-2 text-soft">
            Run ReelStudio on your computer and it writes on the Claude or ChatGPT plan you already pay for. You need Node 22, and Claude Code or Codex signed in. Reels saved here stay here.
          </p>
          <code className="mt-4 block rounded-2xl bg-mist p-4 text-sm wrap-anywhere">{COMMAND}</code>
          <Button
            variant="primary"
            size="lg"
            className="mt-4 w-full"
            onClick={() =>
              navigator.clipboard.writeText(COMMAND).then(
                () => setCopied(true),
                () => setError("Copying didn’t work. Select the text instead."),
              )
            }
          >
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </Button>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Dialog>
  );
}
