import { clipSound } from "./listen";
import { openPicture } from "./media";
import { DEFAULT_LOOK, isLight } from "./look";
import { INK } from "./paint";
import { captionBand, safeArea } from "./safe";
import { Scene, SceneError, type Setting } from "./stage";
import { isHalf, type Segment } from "./timeline";
import { FPS, FRAME_H, FRAME_W, type Clip, type Layout, type Project, type Shot } from "./types";

/** Half the frame, for the layouts that share it. */
export const HALF = FRAME_H / 2;

type Reel = Pick<Project, "look" | "style" | "language" | "brief">;

/** The pictures a scene may show, by the names it knows them by: the person's own as pic1, and photographs that were found. */
export function picturesFor(shot: Pick<Shot, "picture" | "art">, clips: ReadonlyMap<string, Clip>): Map<string, Clip> {
  const all = [...(shot.picture ? [["pic1", shot.picture] as const] : []), ...(shot.art?.photos ?? []).map((p) => [p.name, p.clipId] as const)];
  return new Map(all.flatMap(([name, id]) => {
    const clip = clips.get(id);
    return clip ? [[name, clip] as const] : [];
  }));
}

async function loudness(segment: Segment, clips: ReadonlyMap<string, Clip>): Promise<number[]> {
  const clip = segment.sound && clips.get(segment.sound.clipId);
  if (!clip?.hasAudio) return Array.from({ length: segment.frames }, () => 0);
  const { samples, sampleRate } = await clipSound(clip);
  const step = sampleRate / FPS;
  const from = (segment.sound?.start ?? 0) * sampleRate;
  const levels = Array.from({ length: segment.frames }, (_, f) => {
    let sum = 0;
    const at = Math.floor(from + f * step);
    for (let i = at; i < at + step; i += 2) sum += (samples[i] ?? 0) ** 2;
    return Math.sqrt((2 * sum) / step);
  });
  const most = Math.max(0.01, ...levels);
  return levels.map((l) => Math.round((l / most) * 100) / 100);
}

/** Half a frame that is still sliding into its place has moved enough. */
const whips = (s: Segment) => !(s.fresh && isHalf(s.layout));

/** The pages a line stands on, by headline and site, so that a scene shows what is really written there. */
export const pagesOf = (shot: Pick<Shot, "sources">) =>
  (shot.sources ?? []).flatMap(({ title, url }) => {
    const site = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "";
    // Pages end their title with their own name, which stands above it already.
    const clean = title.replace(/\s+/g, " ").replace(/\s[|–—-]\s[^|–—-]{2,40}$/, "").trim().slice(0, 140);
    return site && clean ? [{ title: clean, site }] : [];
  });

/** What the scene of a segment is told. Exported so a scene can be tried before it is kept. */
export async function settingFor(segment: Segment, reel: Reel, clips: ReadonlyMap<string, Clip>, layout: Layout | "scene", speaks: boolean): Promise<Setting> {
  const { style, language } = reel;
  const { bg, alt, ink, pop } = reel.look ?? DEFAULT_LOOK;
  const from = segment.sound?.start ?? 0;
  return {
    w: FRAME_W,
    h: isHalf(layout) ? HALF : FRAME_H,
    seconds: segment.frames / FPS,
    words: segment.words.map((w) => ({ ...w, start: Math.max(0, w.start - from), end: w.end - from })),
    levels: await loudness(segment, clips),
    colours: { bg, alt, ink, pop, accent: style.accent, onAccent: isLight(style.accent) ? INK : "#FFFFFF" },
    type: style.lettering ?? "condensed",
    safe: safeArea(layout, style.captionsOn && !speaks),
    band: style.captionsOn && !speaks ? captionBand(layout, style.captionY) : null,
    solid: layout !== "over",
    locale: language === "en" ? "en-US" : "en-IN",
    sources: pagesOf(segment.shot),
    enter: whips(segment) && segment.index > 0 && segment.shot.transition === "whip",
    leave: whips(segment) && segment.leaves === "whip",
  };
}

/** A scene that knows its shot, and gives up on itself once it has failed. */
export class Act {
  failed: string | null = null;
  constructor(private readonly scene: Promise<Scene>) {
    this.scene.catch(() => undefined);
  }

  /** Null when the scene cannot be drawn; the caller then draws the shot without it. */
  async frame(frame: number, scale = 1): Promise<ImageBitmap | null> {
    if (this.failed) return null;
    for (let tries = 0; ; tries++) {
      try {
        return await (await this.scene).frame(frame, scale);
      } catch (e) {
        // The stage can go down because of another scene or a lost connection. That is no fault of this one.
        if (!(e instanceof SceneError)) {
          if (tries < 2) continue;
          console.warn("stage:", e);
          return null;
        }
        this.failed = e.message;
        console.warn("scene:", this.failed);
        return null;
      }
    }
  }
  async faults(frame: number): Promise<string[]> {
    return (await this.scene).faults(frame);
  }
  drop() {
    void this.scene.then((s) => s.drop(), () => undefined);
  }
}

const acts = new Map<string, Act>();
const KEPT = 40;

export function rehearse(code: string, setting: Promise<Setting> | Setting, pictures: ReadonlyMap<string, Clip>): Act {
  return new Act(
    (async () => {
      const open = new Map<string, ImageBitmap>();
      for (const [name, p] of pictures) {
        const image = (await openPicture(p))?.image;
        if (image instanceof ImageBitmap) open.set(name, image);
      }
      return new Scene(code, await setting, open);
    })(),
  );
}

/** The written scene of a segment, ready to be asked for frames. Null when it has none that fits. */
export function actFor(segment: Segment, reel: Reel, clips: ReadonlyMap<string, Clip>): Act | null {
  const { art } = segment.shot;
  if (!segment.layout || !art) return null;
  const { look, style, language } = reel;
  const pictures = picturesFor(segment.shot, clips);
  const key = JSON.stringify([
    art.code, segment.layout, segment.frames, segment.sound, segment.words, look, style.accent, style.lettering, style.captionsOn, language, [...pictures].map(([name, p]) => [name, p.id]), segment.index > 0 && segment.shot.transition === "whip", segment.leaves === "whip", segment.fresh, segment.shot.sources,
  ]);
  let act = acts.get(key);
  if (act) acts.delete(key);
  else act = rehearse(art.code, settingFor(segment, reel, clips, segment.layout, art.speaks), pictures);
  // Most recently used last.
  acts.set(key, act);
  for (const [old, oldest] of acts) {
    if (acts.size <= KEPT) break;
    oldest.drop();
    acts.delete(old);
  }
  return act;
}

/** Gives a scene that failed a fresh start the next time it is asked for. */
export function forgetAct(act: Act) {
  for (const [key, a] of acts) if (a === act) acts.delete(key);
  act.drop();
}
