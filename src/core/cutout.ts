import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import type { Picture } from "./draw";
import { figureIn, type Figure } from "./framing";

/** Finds the person in a picture, on this device. */
let model: Promise<ImageSegmenter> | null = null;

function load(): Promise<ImageSegmenter> {
  model ??= (async () => {
    const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = { wasmLoaderPath: "/vision/vision_wasm_internal.js", wasmBinaryPath: "/vision/vision_wasm_internal.wasm" };
    const make = (delegate: "GPU" | "CPU") =>
      ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/vision-person.tflite", delegate },
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    return make("GPU").catch(() => make("CPU"));
  })();
  model.catch(() => (model = null));
  return model;
}

/** Null when this browser cannot do it; the person is then shown in a corner instead. */
export async function openCutter(): Promise<Cutter | null> {
  try {
    return new Cutter(await load());
  } catch (e) {
    console.warn("cut-out:", e);
    return null;
  }
}

/** The size the model looks at; more only makes it slower. */
const LOOK_W = 256;

export class Cutter {
  private readonly small = document.createElement("canvas");
  private readonly mask = document.createElement("canvas");
  private readonly whole = document.createElement("canvas");
  private readonly rim = document.createElement("canvas");

  constructor(private readonly model: ImageSegmenter) {}

  /** Where somebody is in a picture, and how light it is, 0 to 1. */
  find(pic: Picture): { figure: Figure | null; light: number } {
    const h = Math.max(1, Math.round((LOOK_W * pic.height) / pic.width));
    const { small } = this;
    small.width = LOOK_W;
    small.height = h;
    const look = small.getContext("2d", { willReadFrequently: true });
    if (!look) return { figure: null, light: 1 };
    look.drawImage(pic.image, 0, 0, LOOK_W, h);
    const { data } = look.getImageData(0, 0, LOOK_W, h);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 64, n++) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    const found = this.model.segment(small);
    const sure = found.confidenceMasks?.[0];
    const figure = sure ? figureIn(sure.getAsFloat32Array(), sure.width, sure.height) : null;
    found.close();
    return { figure, light: sum / n / 255 };
  }

  /** The same picture with everything but the person see-through, with a white edge like a sticker if wanted. Good until the next call. */
  cut(pic: Picture, sticker = false): Picture {
    const h = Math.max(1, Math.round((LOOK_W * pic.height) / pic.width));
    const { small, mask, whole } = this;
    if (small.width !== LOOK_W || small.height !== h) {
      small.width = LOOK_W;
      small.height = h;
    }
    const look = small.getContext("2d", { willReadFrequently: true });
    const paint = mask.getContext("2d");
    if (!look || !paint) return pic;
    look.drawImage(pic.image, 0, 0, LOOK_W, h);
    const found = this.model.segment(small);
    const sure = found.confidenceMasks?.[0];
    if (!sure) return pic;
    const values = sure.getAsFloat32Array();
    const { width: mw, height: mh } = sure;
    const image = new ImageData(mw, mh);
    for (let i = 0; i < values.length; i++) {
      // A steeper edge than the model's own, or the old background glows around the hair.
      const v = Math.min(1, Math.max(0, (values[i] - 0.35) / 0.4));
      image.data[i * 4 + 3] = v * v * (3 - 2 * v) * 255;
    }
    found.close();
    mask.width = mw;
    mask.height = mh;
    paint.putImageData(image, 0, 0);

    const w = Math.min(pic.width, 1080);
    const tall = Math.round((w * pic.height) / pic.width);
    if (whole.width !== w || whole.height !== tall) {
      whole.width = w;
      whole.height = tall;
    }
    const ctx = whole.getContext("2d");
    if (!ctx) return pic;
    ctx.globalCompositeOperation = "copy";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(mask, 0, 0, w, tall);
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(pic.image, 0, 0, w, tall);
    ctx.globalCompositeOperation = "source-over";
    const { rim } = this;
    if (sticker) {
      rim.width = w;
      rim.height = tall;
    }
    const edge = sticker ? rim.getContext("2d") : null;
    if (!edge) return { image: whole, width: w, height: tall };
    for (let i = 0; i < 16; i++) edge.drawImage(mask, Math.cos((i / 8) * Math.PI) * 11, Math.sin((i / 8) * Math.PI) * 11, w, tall);
    edge.globalCompositeOperation = "source-in";
    edge.fillStyle = "#F8F6F0";
    edge.fillRect(0, 0, w, tall);
    edge.globalCompositeOperation = "source-over";
    edge.drawImage(whole, 0, 0);
    return { image: rim, width: w, height: tall };
  }
}
