/** What has been won on this device, and the sounds that go with it. */
const FINISHED = "reelstudio-finished";
const QUIET = "reelstudio-quiet";

/** Holds what storage would not take, so this visit at least stays consistent. */
const unsaved = new Map<string, string>();

function read(key: string): string | null {
  const kept = unsaved.get(key);
  if (kept !== undefined) return kept;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
}

/** Ids of reels exported at least once. Deleting a reel does not take it back. */
export function finishedReels(): string[] {
  try {
    const list: unknown = JSON.parse(read(FINISHED) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function addFinished(id: string): number {
  const all = [...new Set([...finishedReels(), id])];
  write(FINISHED, JSON.stringify(all));
  return all.length;
}

const MILESTONES = [0, 1, 3, 5, 10, 25, 50, 100];
/** The milestone last reached and the one to aim for. Past 100, every hundred. */
export function milestone(count: number): { from: number; next: number } {
  const from = MILESTONES.findLast((m) => count >= m) ?? 0;
  if (from === 100) return { from: count - (count % 100), next: count - (count % 100) + 100 };
  return { from, next: MILESTONES[MILESTONES.indexOf(from) + 1] };
}

export const soundOn = () => read(QUIET) !== "1";
export const setSound = (on: boolean) => write(QUIET, on ? "0" : "1");

let audio: AudioContext | null = null;
const TUNES = { pop: [587], win: [294, 440, 587] };

export function play(tune: keyof typeof TUNES) {
  if (!soundOn()) return;
  navigator.vibrate?.(tune === "win" ? [15, 60, 35] : 12);
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const ctx = audio;
    TUNES[tune].forEach((pitch, i) => {
      const at = ctx.currentTime + 0.02 + i * 0.13;
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.type = "sine";
      tone.frequency.value = pitch;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.14, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
      tone.connect(gain).connect(ctx.destination);
      tone.start(at);
      tone.stop(at + 0.75);
    });
  } catch {
    // No sound is fine.
  }
}
