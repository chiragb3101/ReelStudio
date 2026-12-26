/** Accounts the desktop app can keep a key for. */
export type KeyName = "elevenlabs" | "openrouter";

/** What `desktop/preload.cjs` offers the page. Only there in the Mac app. */
interface Desktop {
  /** Which keys are saved. The keys themselves never come back. */
  keys: () => Promise<KeyName[]>;
  /** Saves a key, or removes it when empty. Resolves to what is wrong, or to an empty string. */
  saveKey: (name: KeyName, value: string) => Promise<string>;
}
declare global {
  interface Window {
    desktop?: Desktop;
  }
}
