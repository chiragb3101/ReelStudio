import { drawFrame, type Picture } from "./draw";
import { segmentAudio } from "./export";
import { openPicture } from "./media";
import { loadFonts } from "./paint";
import type { Segment, Timeline } from "./timeline";
import { FPS, FRAME_H, FRAME_W, SAMPLE_RATE, type Clip, type Style } from "./types";

export interface PlayerState {
  playing: boolean;
  loading: boolean;
  frame: number;
  /** Some sound could not be read, so the preview is quieter than the reel should be. */
  muted?: boolean;
}

/** Seconds of sound to have ready. */
const AHEAD = 8;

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
  private readonly stills = new Map<string, Picture | null>();
  private timeline: Timeline = { segments: [], frames: 0, seconds: 0 };
  private clips: ReadonlyMap<string, Clip> = new Map();
  private style: Style | null = null;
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

  load(timeline: Timeline, clips: ReadonlyMap<string, Clip>, style: Style) {
    const key = (t: Timeline) =>
      t.segments.map((s) => `${s.shot.clipId}:${s.sourceStart}:${this.soundKey(s)}`).join("|");
    const cut = key(timeline) !== key(this.timeline);
    this.timeline = timeline;
    this.clips = clips;
    this.style = style;
    // Decks hold segments from the old timeline; refresh them so captions follow edits.
    for (const deck of this.decks) deck.segment = null;
    if (cut) {
      if (this.state.playing) this.pause();
      this.set({ frame: Math.min(this.state.frame, Math.max(0, timeline.frames - 1)) });
    }
    this.openStills();
    if (!this.state.playing) this.cue();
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

  private paint() {
    if (this.dead || !this.style) return;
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
    drawFrame(this.ctx, segment, this.state.frame - segment.startFrame, picture, this.style);
  }

  private mix(segment: Segment): Promise<AudioBuffer> {
    const key = this.soundKey(segment);
    let found = this.mixes.get(key);
    if (!found) {
      found = segmentAudio(segment, this.clips);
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
      await this.mix(segments[0]);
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
    if (frame !== this.state.frame) this.set({ frame });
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
