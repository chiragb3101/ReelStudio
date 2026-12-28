import { actFor, type Act } from "./art";
import { openCutter, type Cutter } from "./cutout";
import { drawFrame, type Picture } from "./draw";
import { openPicture } from "./media";
import { loadFonts } from "./paint";
import { Mix } from "./sound";
import { isSticker } from "./setup";
import type { Segment, Timeline } from "./timeline";
import { FPS, FRAME_H, FRAME_W, SAMPLE_RATE, type Clip, type Project } from "./types";

export interface PlayerState {
  playing: boolean;
  loading: boolean;
  frame: number;
  /** Some sound could not be read, so the preview is quieter than the reel should be. */
  muted?: boolean;
}

/** Seconds of sound to have ready. */
const AHEAD = 8;
/** Frames of written scenes to have ready, drawn smaller than the export draws them. */
const DRAWN_AHEAD = 10;
const SMALL = 0.5;
/** Requests the stage may be working through. More only makes a slow one later. */
const AT_ONCE = DRAWN_AHEAD;

/** What of a reel the player needs besides its shots. */
export type Reel = Pick<Project, "style" | "look" | "language" | "brief" | "music" | "setup">;

interface Deck {
  video: HTMLVideoElement;
  clipId: string | null;
  url: string | null;
  segment: Segment | null;
}

/**
 * Plays the edit on a canvas. The sound is the same mix the export writes, and the
 * audio clock drives the picture. Two video elements leapfrog so cuts do not stall.
 */
export class Player {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly decks: [Deck, Deck];
  private audio: AudioContext | null = null;
  private nodes: AudioBufferSourceNode[] = [];
  private readonly mixes = new Map<string, Promise<AudioBuffer>>();
  private mixer: Mix | null = null;
  private mixKey = "";
  /** Frames of written scenes, by their place in the reel. Null while on its way. */
  private readonly drawn = new Map<number, ImageBitmap | null>();
  private asked = 0;
  /** How long a frame of a scene takes to come back, in milliseconds. */
  private wait = 30;
  /** Counts edits, so a frame of an older one is thrown away when it arrives. */
  private edit = 0;
  private cutter: Cutter | null | undefined;
  private readonly stills = new Map<string, Picture | null>();
  private timeline: Timeline = { segments: [], frames: 0, seconds: 0 };
  private clips: ReadonlyMap<string, Clip> = new Map();
  private reel: Reel | null = null;
  private raf = 0;
  private clockStart = 0;
  private playFrom = 0;
  private playToken = 0;
  private dead = false;
  state: PlayerState = { playing: false, loading: false, frame: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly onState: (s: PlayerState) => void,
  ) {
    canvas.width = FRAME_W;
    canvas.height = FRAME_H;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas is unavailable");
    this.ctx = ctx;
    this.decks = [this.makeDeck(), this.makeDeck()];
    void loadFonts().then(() => this.paint());
  }

  private makeDeck(): Deck {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const repaint = () => {
      if (!this.state.playing) this.paint();
    };
    video.addEventListener("seeked", repaint);
    video.addEventListener("loadeddata", repaint);
    return { video, clipId: null, url: null, segment: null };
  }

  private set(patch: Partial<PlayerState>) {
    this.state = { ...this.state, ...patch };
    if (!this.dead) this.onState(this.state);
  }

  load(timeline: Timeline, clips: ReadonlyMap<string, Clip>, reel: Reel) {
    const key = (t: Timeline) =>
      t.segments.map((s) => `${s.shot.clipId}:${s.sourceStart}:${this.soundKey(s)}`).join("|");
    const cut = key(timeline) !== key(this.timeline);
    this.timeline = timeline;
    this.clips = clips;
    this.reel = reel;
    // Decks hold segments from the old timeline; refresh them so captions follow edits.
    for (const deck of this.decks) deck.segment = null;
    // Music runs through every shot, so a change anywhere can be heard everywhere.
    const { segments } = timeline;
    const mixKey = Mix.key(timeline, reel.music ?? null);
    if (mixKey !== this.mixKey) {
      this.mixKey = mixKey;
      this.mixer = new Mix(timeline, clips, reel.music ?? null);
      // A scene finished in the background must not stop the playback; what follows already has the new sound.
      this.mixes.clear();
    }
    if (cut) {
      if (this.state.playing) this.pause();
      this.set({ frame: Math.min(this.state.frame, Math.max(0, timeline.frames - 1)) });
    }
    this.edit++;
    this.forgetDrawn(() => true);
    this.openStills();
    if (this.cutter === undefined && segments.some((s) => s.layout === "behind")) {
      this.cutter = null;
      void openCutter().then((c) => {
        // It is tried again after the next change.
        this.cutter = c ?? undefined;
        if (c && !this.state.playing) this.paint();
      });
    }
    if (!this.state.playing) this.cue();
  }

  private act(segment: Segment): Act | null {
    const act = this.reel && actFor(segment, this.reel, this.clips);
    return act?.failed ? null : act;
  }

  private forgetDrawn(which: (frame: number) => boolean) {
    for (const [frame, image] of this.drawn) {
      if (!which(frame)) continue;
      image?.close();
      this.drawn.delete(frame);
    }
  }

  /** Have the scenes around the playhead drawn. Resolves when `from` itself is there. */
  private async rehearse(from: number, count: number): Promise<void> {
    const { edit } = this;
    this.forgetDrawn((f) => f < from - DRAWN_AHEAD || f > from + DRAWN_AHEAD * 2);
    let first: Promise<void> | undefined;
    // Behind already: ask for the frames that will be due when the answer comes, or every answer is late.
    const begin = this.state.playing && !this.state.loading && !this.drawn.get(from) ? from + Math.min(DRAWN_AHEAD, Math.round((this.wait * FPS) / 1000)) : from;
    for (let f = begin; f < begin + count; f++) {
      if (this.asked >= AT_ONCE) break;
      const segment = this.find(f);
      const act = segment && !this.drawn.has(f) ? this.act(segment) : null;
      if (!segment || !act) continue;
      this.drawn.set(f, null);
      this.asked++;
      const since = performance.now();
      const done = act.frame(f - segment.startFrame, SMALL).then((image) => {
        this.asked--;
        this.wait += (performance.now() - since - this.wait) * 0.2;
        if (edit !== this.edit || this.dead || !this.drawn.has(f)) return image?.close();
        if (image) this.drawn.set(f, image);
        if (!this.state.playing && f === this.state.frame) this.paint();
      });
      if (f === from) first = done;
    }
    await first;
  }

  /** Decode the pictures scenes use ahead of time, since painting cannot wait. */
  private openStills() {
    const wanted = new Set(this.timeline.segments.flatMap((s) => (s.kind === "scene" && s.shot.picture) || []));
    for (const id of this.stills.keys()) if (!wanted.has(id)) this.stills.delete(id);
    for (const id of wanted) {
      const clip = this.clips.get(id);
      if (!clip || this.stills.has(id)) continue;
      this.stills.set(id, null);
      void openPicture(clip).then((pic) => {
        if (this.stills.has(id)) this.stills.set(id, pic);
        if (!this.state.playing) this.paint();
      });
    }
  }

  private soundKey(s: Segment) {
    return `${s.sound?.clipId}:${s.sound?.start}:${s.frames}`;
  }

  private find(frame: number): Segment | undefined {
    return this.timeline.segments.find(
      (s) => frame >= s.startFrame && frame < s.startFrame + s.frames,
    );
  }

  private deckFor(segment: Segment, other?: Deck): Deck | null {
    const clip = segment.shot.clipId ? this.clips.get(segment.shot.clipId) : undefined;
    if (segment.kind !== "clip" || !clip) return null;
    let deck = this.decks.find((d) => d.segment?.startFrame === segment.startFrame);
    deck ??= this.decks.find((d) => d !== other && d.clipId === clip.id);
    deck ??= this.decks.find((d) => d !== other);
    if (!deck) return null;
    if (deck.clipId !== clip.id) {
      if (deck.url) URL.revokeObjectURL(deck.url);
      deck.url = URL.createObjectURL(clip.blob);
      deck.clipId = clip.id;
      deck.video.src = deck.url;
    }
    if (deck.segment !== segment) {
      deck.segment = segment;
      if (!this.state.playing || deck.video.paused) deck.video.currentTime = segment.sourceStart;
    }
    return deck;
  }

  /** A made voice can outlast the trimmed footage under it; the last picture then holds, as in the export. */
  private sourceTime(segment: Segment, frame: number) {
    const time = segment.sourceStart + (frame - segment.startFrame) / FPS;
    return Math.min(time, Math.max(0, segment.sourceEnd - 1 / FPS));
  }

  /** Point the video at the paused position. */
  private cue() {
    void this.rehearse(this.state.frame, 1);
    const segment = this.find(this.state.frame);
    if (!segment) {
      this.paint();
      return;
    }
    const deck = this.deckFor(segment);
    if (deck) {
      const other = this.decks.find((d) => d !== deck);
      other?.video.pause();
      deck.video.pause();
      const want = this.sourceTime(segment, this.state.frame) + 0.5 / FPS;
      if (Math.abs(deck.video.currentTime - want) > 0.01) deck.video.currentTime = want;
    }
    this.paint();
  }

  /** The scene at this frame, or the last one there is when the stage falls behind. */
  private staged(segment: Segment): ImageBitmap | null {
    for (let f = this.state.frame; f >= segment.startFrame && f > this.state.frame - DRAWN_AHEAD; f--) {
      const image = this.drawn.get(f);
      if (image) return image;
    }
    return null;
  }

  private paint() {
    if (this.dead || !this.reel) return;
    const segment = this.find(this.state.frame);
    if (!segment) {
      this.ctx.fillStyle = "#101315";
      this.ctx.fillRect(0, 0, FRAME_W, FRAME_H);
      return;
    }
    let picture: Picture | null = null;
    if (segment.kind === "clip") {
      const deck = this.decks.find((d) => d.segment?.startFrame === segment.startFrame);
      // Nothing decoded yet: keep the last picture on screen instead of flashing black.
      if (!deck || deck.video.readyState < 2) return;
      const { videoWidth: width, videoHeight: height } = deck.video;
      picture = { image: deck.video, width, height };
    } else if (segment.shot.picture) {
      picture = this.stills.get(segment.shot.picture) ?? null;
    }
    const image = this.staged(segment);
    // Nothing drawn yet: hold the last picture rather than flash the version without its scene.
    if (!image && this.act(segment)) return;
    const cut = segment.layout === "behind" && !!this.cutter;
    drawFrame(this.ctx, segment, this.state.frame - segment.startFrame, image && cut && picture && this.cutter ? this.cutter.cut(picture, isSticker(this.reel)) : picture, this.reel.style, { image, cut });
  }

  private mix(segment: Segment): Promise<AudioBuffer> {
    const key = this.soundKey(segment);
    let found = this.mixes.get(key);
    if (!found) {
      found = this.mixer ? this.mixer.segment(segment) : Promise.reject(new Error("nothing to play"));
      found.catch(() => this.mixes.delete(key));
      this.mixes.set(key, found);
      const [oldest] = this.mixes.keys();
      if (this.mixes.size > 6 && oldest) this.mixes.delete(oldest);
    }
    return found;
  }

  async play(): Promise<void> {
    if (this.state.playing || !this.timeline.frames) return;
    const token = ++this.playToken;
    // Must be created inside the tap, or iOS keeps it silent.
    this.audio ??= new AudioContext({ sampleRate: SAMPLE_RATE });
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    const resumed = this.audio.resume();
    const from = this.state.frame >= this.timeline.frames - 1 ? 0 : this.state.frame;
    this.set({ playing: true, loading: true, frame: from, muted: false });

    try {
      const segments = this.timeline.segments.filter((s) => s.startFrame + s.frames > from);
      await Promise.all([this.mix(segments[0]), this.rehearse(from, DRAWN_AHEAD)]);
      await resumed;
      if (token !== this.playToken || this.dead) return;
      const first = segments[0];
      const deck = first && this.deckFor(first);
      if (deck) {
        deck.video.currentTime = this.sourceTime(first, from);
        await deck.video.play().catch(() => undefined);
      }
      if (token !== this.playToken || this.dead) return;
      const at = this.audio.currentTime + 0.06;
      this.playFrom = from;
      this.clockStart = at;
      this.set({ loading: false });
      void this.feed(segments, token, this.audio);
      this.tick();
    } catch (e) {
      if (token !== this.playToken) return;
      this.set({ playing: false, loading: false });
      throw e;
    }
  }

  /** Queue sound a little ahead of the playhead, so a long reel never sits decoded in memory. */
  private async feed(segments: readonly Segment[], token: number, audio: AudioContext) {
    for (const s of segments) {
      const at = this.clockStart + (s.startFrame - this.playFrom) / FPS;
      while (at - audio.currentTime > AHEAD) {
        await new Promise((r) => setTimeout(r, 250));
        if (token !== this.playToken || this.dead) return;
      }
      const buffer = await this.mix(s).catch(() => null);
      if (token !== this.playToken || this.dead || !this.state.playing) return;
      if (!buffer) {
        this.set({ muted: true });
        continue;
      }
      const node = audio.createBufferSource();
      node.buffer = buffer;
      node.connect(audio.destination);
      const late = audio.currentTime - at;
      if (late <= 0) node.start(at);
      else if (late < buffer.duration) node.start(0, late);
      this.nodes.push(node);
    }
  }

  private tick = () => {
    if (!this.state.playing || !this.audio || this.dead) return;
    const elapsed = Math.max(0, this.audio.currentTime - this.clockStart);
    const frame = this.playFrom + Math.floor(elapsed * FPS);
    if (frame >= this.timeline.frames) {
      this.stopSources();
      this.set({ playing: false, frame: this.timeline.frames - 1 });
      this.paint();
      return;
    }
    const segment = this.find(frame);
    if (segment) {
      const deck = this.deckFor(segment);
      if (deck) {
        const want = this.sourceTime(segment, frame);
        const behind = want - deck.video.currentTime;
        const held = segment.sourceStart + (frame - segment.startFrame) / FPS > want + 1e-6;
        if (held) {
          deck.video.pause();
          if (Math.abs(behind) > 0.5 / FPS && !deck.video.seeking) deck.video.currentTime = want;
        } else if (Math.abs(behind) > 0.2 && !deck.video.seeking) deck.video.currentTime = want;
        // Small drift is pulled in by speed; seeking for it would stutter.
        if (!held) deck.video.playbackRate = Math.abs(behind) < 0.03 ? 1 : behind > 0 ? 1.06 : 0.94;
        if (!held && deck.video.paused && !deck.video.ended) void deck.video.play().catch(() => undefined);
      }
      const next = this.timeline.segments[segment.index + 1];
      for (const d of this.decks) if (d !== deck && !d.video.paused) d.video.pause();
      if (next) this.deckFor(next, deck ?? undefined);
    }
    if (frame !== this.state.frame) {
      this.set({ frame });
      void this.rehearse(frame, DRAWN_AHEAD);
    }
    this.paint();
    this.raf = requestAnimationFrame(this.tick);
  };

  private stopSources() {
    cancelAnimationFrame(this.raf);
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        // Already ended.
      }
    }
    this.nodes = [];
    for (const d of this.decks) d.video.pause();
  }

  pause() {
    this.playToken++;
    this.stopSources();
    this.set({ playing: false, loading: false });
    this.cue();
  }

  seek(frame: number) {
    const target = Math.max(0, Math.min(this.timeline.frames - 1, Math.round(frame)));
    const resume = this.state.playing;
    if (resume) this.pause();
    this.set({ frame: target });
    this.cue();
    if (resume) void this.play();
  }

  destroy() {
    this.dead = true;
    this.forgetDrawn(() => true);
    this.playToken++;
    this.stopSources();
    for (const d of this.decks) {
      d.video.removeAttribute("src");
      d.video.load();
      if (d.url) URL.revokeObjectURL(d.url);
    }
    void this.audio?.close();
  }
}
