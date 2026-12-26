import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

const MODEL = "onnx-community/whisper-base_timestamped";

export type WhisperRequest = { id: number; audio: Float32Array; language: string };
export type WhisperReply =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "ready" }
  | { kind: "result"; id: number; words: { text: string; start: number; end: number }[] }
  | { kind: "error"; id: number; message: string };

const post = (m: WhisperReply) => self.postMessage(m);
let model: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (!model) {
    const files = new Map<string, { loaded: number; total: number }>();
    model = pipeline("automatic-speech-recognition", MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p) => {
        if (p.status !== "progress" || !p.file.endsWith(".onnx")) return;
        files.set(p.file, { loaded: p.loaded, total: p.total });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        post({ kind: "download", loaded, total });
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>;
    model.then(
      () => post({ kind: "ready" }),
      () => (model = null),
    );
  }
  return model;
}

let queue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<WhisperRequest>) => {
  const { id, audio, language } = event.data;
  queue = queue.then(async () => {
    try {
      const listen = await load();
      const out = await listen(audio, {
        return_timestamps: "word",
        chunk_length_s: 29,
        stride_length_s: 5,
        language,
        task: "transcribe",
      });
      const result = Array.isArray(out) ? out[0] : out;
      const chunks = (result.chunks ?? []) as { text: string; timestamp: [number, number | null] }[];
      const words = chunks.flatMap((c) => {
        const [start, end] = c.timestamp;
        const text = c.text.trim();
        return text && typeof start === "number"
          ? [{ text, start, end: Math.max(start + 0.05, end ?? start + 0.3) }]
          : [];
      });
      post({ kind: "result", id, words });
    } catch (e) {
      post({ kind: "error", id, message: e instanceof Error ? e.message : String(e) });
    }
  });
};
