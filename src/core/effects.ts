import { readAudio } from "./media";
import { effect, type Composed, type Effect } from "./synth";
import { RECORDED, SAMPLE_RATE, type SoundKind } from "./types";

type Recorded = (typeof RECORDED)[number];

/** Each file is cut and levelled already. `lead` is where in it the moment is; `else` stands in when it cannot be had. */
const FILES: Record<Recorded, { lead: number; seconds: number; else: Composed }> = {
  cash: { lead: 0.1, seconds: 1.75, else: "ding" },
  coins: { lead: 0.06, seconds: 1.5, else: "ding" },
  typing: { lead: 0, seconds: 1.5, else: "tick" },
  clock: { lead: 0.03, seconds: 2.0, else: "tick" },
  door: { lead: 0.04, seconds: 0.8, else: "boom" },
  applause: { lead: 0.1, seconds: 2.6, else: "ding" },
  heartbeat: { lead: 0.03, seconds: 1.75, else: "boom" },
  horn: { lead: 0.05, seconds: 0.55, else: "pop" },
  thunder: { lead: 0.2, seconds: 2.8, else: "boom" },
};

const isRecorded = (kind: SoundKind): kind is Recorded => (RECORDED as readonly string[]).includes(kind);
const loaded = new Map<Recorded, Promise<Effect>>();

async function load(kind: Recorded): Promise<Effect> {
  const r = await fetch(`/sounds/${kind}.mp3`);
  if (!r.ok) throw new Error(`no sound: ${kind}`);
  const { lead, seconds } = FILES[kind];
  const buffer = await readAudio(await r.blob(), 0, Math.round(seconds * SAMPLE_RATE), SAMPLE_RATE, 1);
  return { sound: buffer.getChannelData(0), lead };
}

/** An effect, ready to be mixed. A reel is never held up by a sound that does not load. */
export async function soundOf(kind: SoundKind): Promise<Effect> {
  if (!isRecorded(kind)) return effect(kind);
  let sound = loaded.get(kind);
  if (!sound) loaded.set(kind, (sound = load(kind)));
  return sound.catch(() => {
    loaded.delete(kind);
    return effect(FILES[kind].else);
  });
}
