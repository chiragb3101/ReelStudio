import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import type { Picture } from "./draw";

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

  constructor(private readonly model: ImageSegmenter) {}

  /** The same picture with everything but the person see-through. Good until the next call. */
  cut(pic: Picture): Picture {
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
    return { image: whole, width: w, height: tall };
  }
}
