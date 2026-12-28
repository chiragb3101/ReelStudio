import { BODY, FACES, fontFile } from "./fonts";
import type { Lettering, Word } from "./types";

/** Everything a written scene is told about the shot it is for. */
export interface Setting {
  w: number;
  h: number;
  seconds: number;
  /** In seconds from the start of the shot. */
  words: Word[];
  /** How loud the voice is, 30 times a second, 0 to 1. */
  levels: number[];
  colours: { bg: string; alt: string; ink: string; pop: string; accent: string; onAccent: string };
  type: Lettering;
  /** Where nothing covers the scene: Instagram's own buttons, captions, or the person. */
  safe: { x: number; y: number; w: number; h: number };
  /** The strip captions lie on, when there are any. */
  band: { y: number; h: number } | null;
  /** The scene is the ground itself, so nothing may be left see-through. */
  solid: boolean;
  locale: string;
  /** The pages the line takes its facts from, as people read them. */
  sources?: { title: string; site: string }[];
  /** Everything on it is whipped in at the start, or away at the end, over ground that stays. */
  enter?: boolean;
  leave?: boolean;
}

/** What went wrong in a scene, in words the model that wrote it can use. */
export class SceneError extends Error {}
/** The stage went down, not through any fault of the scene that was waiting. */
class StageClosed extends Error {}

/*
 * Scenes are code written by a model, for anybody who types an idea, so they are treated as hostile:
 * the frame has no origin (no cookies, storage or access to this page), its policy forbids every
 * connection, and the code runs in a worker in there that can be stopped when it hangs.
 */
const PAGE = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"><script>
onmessage = (e) => {
  onmessage = null;
  const worker = new Worker(URL.createObjectURL(new Blob([e.data], { type: "text/javascript" })));
  worker.onerror = () => e.ports[1].postMessage("broken");
  worker.postMessage(0, [e.ports[0]]);
};
</script>`;

/** A frame takes a few milliseconds. One that takes this long is never going to finish. */
const PATIENCE = 6000;

interface Reply {
  n: number;
  error?: string;
  image?: ImageBitmap;
  faults?: string[];
}

class Theatre {
  private readonly frame = document.createElement("iframe");
  private readonly waiting = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void }>();
  private n = 0;
  private port: MessagePort | null = null;
  readonly ready: Promise<void>;
  dead = false;

  constructor() {
    this.ready = this.start();
    this.ready.catch(() => this.close());
  }

  private async start() {
    const [source, ...fonts] = await Promise.all([
      fetch("/stage.js").then((r) => (r.ok ? r.text() : Promise.reject(new Error(`stage: ${r.status}`)))),
      ...[...FACES, BODY].map(async (f) => ({ family: f.family, weight: f.weight, range: f.range, data: await fontFile(f.file) })),
    ]);
    this.frame.setAttribute("sandbox", "allow-scripts");
    this.frame.setAttribute("aria-hidden", "true");
    this.frame.tabIndex = -1;
    // Not display: none, which some browsers take as leave not to run it.
    this.frame.style.cssText = "position:fixed;width:1px;height:1px;left:-9px;top:0;border:0;visibility:hidden";
    this.frame.srcdoc = PAGE;
    await new Promise<void>((resolve) => {
      this.frame.onload = () => resolve();
      document.body.append(this.frame);
    });
    const [talk, alarm] = [new MessageChannel(), new MessageChannel()];
    talk.port1.onmessage = ({ data }: MessageEvent<Reply>) => {
      const job = this.waiting.get(data.n);
      this.waiting.delete(data.n);
      job?.resolve(data);
    };
    alarm.port1.onmessage = () => this.close();
    this.port = talk.port1;
    this.frame.contentWindow?.postMessage(source, "*", [talk.port2, alarm.port2]);
    const { error } = await this.ask({ do: "fonts", fonts });
    if (error) throw new Error(`stage fonts: ${error}`);
  }

  ask(message: Record<string, unknown>): Promise<Reply> {
    return new Promise((resolve, reject) => {
      if (this.dead || !this.port) return reject(new StageClosed("the stage is closed"));
      const n = ++this.n;
      this.waiting.set(n, { resolve, reject });
      this.watch();
      this.port.postMessage({ ...message, n });
    });
  }

  tell(message: Record<string, unknown>) {
    this.port?.postMessage(message);
  }

  private timer: ReturnType<typeof setTimeout> | undefined;
  private watch() {
    if (this.timer || !this.waiting.size) return;
    const [oldest] = this.waiting.keys();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const [now] = this.waiting.keys();
      if (now !== oldest) return this.watch();
      this.waiting.get(oldest)?.reject(new SceneError("the scene took too long to draw a frame"));
      this.waiting.delete(oldest);
      this.close();
    }, PATIENCE);
  }

  close(why: Error = new StageClosed("the stage stopped")) {
    if (this.dead) return;
    this.dead = true;
    clearTimeout(this.timer);
    this.frame.remove();
    this.port?.close();
    for (const job of this.waiting.values()) job.reject(why);
    this.waiting.clear();
  }
}

let theatre: Theatre | null = null;
function open(): Theatre {
  if (!theatre || theatre.dead) theatre = new Theatre();
  return theatre;
}

let ids = 0;

/** A scene that can be asked for any of its frames, in any order. */
export class Scene {
  private readonly id = ++ids;
  private home: Theatre | null = null;
  private loading: Promise<void> | null = null;

  constructor(
    private readonly code: string,
    private readonly setting: Setting,
    private readonly pictures: ReadonlyMap<string, ImageBitmap>,
  ) {}

  private load(): Promise<void> {
    const at = open();
    // Another scene may have hung and taken the stage with it.
    if (this.home !== at || !this.loading) {
      this.home = at;
      this.loading = (async () => {
        await at.ready;
        const pics = Object.fromEntries(this.pictures);
        const { error } = await at.ask({ do: "load", id: this.id, code: this.code, stage: { ...this.setting, pics } });
        if (error) throw new SceneError(error);
      })();
    }
    return this.loading;
  }

  /** Another scene that hangs takes the stage down with it; this one then goes on on the next. */
  private async ask(message: Record<string, unknown>): Promise<Reply> {
    for (let tries = 0; ; tries++) {
      try {
        await this.load();
        return await (this.home as Theatre).ask({ ...message, id: this.id });
      } catch (e) {
        if (!(e instanceof StageClosed) || tries === 4) throw e;
      }
    }
  }

  async frame(frame: number, scale = 1): Promise<ImageBitmap> {
    const { image, error } = await this.ask({ do: "frame", frame, scale });
    if (!image) throw new SceneError(error ?? "nothing was drawn");
    return image;
  }

  /** Lettering in a frame that collides or is cut off, as measured where it is drawn. */
  async faults(frame: number): Promise<string[]> {
    const { image, faults } = await this.ask({ do: "frame", frame, scale: 0.25, check: true });
    image?.close();
    return faults ?? [];
  }

  drop() {
    if (this.home && !this.home.dead) this.home.tell({ do: "drop", id: this.id });
    this.home = null;
    this.loading = null;
  }
}
