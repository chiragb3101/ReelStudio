/** What a person told the app about themselves, so no reel has to ask for it again. It stays in this browser. */
export interface Profile {
  name: string;
  does: string;
  viewers: string;
  voice: string;
  /** What they usually want viewers to do. */
  next: string;
}

export const NOBODY: Profile = { name: "", does: "", viewers: "", voice: "", next: "" };
/** Longest answer to one question. */
export const PROFILE_FIELD = 280;
const KEY = "reelstudio-profile";

export function readProfile(text: string): Profile {
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return NOBODY;
  }
  if (typeof saved !== "object" || saved === null) return NOBODY;
  const found: Partial<Record<string, unknown>> = { ...saved };
  const field = (key: keyof Profile) => {
    const value = found[key];
    return typeof value === "string" ? value.slice(0, PROFILE_FIELD) : "";
  };
  return { name: field("name"), does: field("does"), viewers: field("viewers"), voice: field("voice"), next: field("next") };
}

/** The profile as the writer reads it, "" when there is none. */
export function aboutOf(p: Profile): string {
  const said: [string, string][] = [
    ["Name", p.name],
    ["What they do", p.does],
    ["Who watches", p.viewers],
    ["How they talk", p.voice],
    ["What they usually want viewers to do", p.next],
  ];
  return said
    .flatMap(([label, value]) => (value.trim() ? [`${label}: ${value.trim()}`] : []))
    .join("\n")
    .slice(0, 1500);
}

const listeners = new Set<() => void>();
/** The stored text itself, for useSyncExternalStore: it is equal while nothing changed. */
export function profileText(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
export function onProfile(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const myProfile = () => readProfile(profileText());
/** False when this browser stores nothing. */
export function keepProfile(p: Profile): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    return false;
  }
  for (const l of listeners) l();
  return true;
}
