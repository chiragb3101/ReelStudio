import {
  AudioBufferSource,
  BufferTarget,
  canEncodeAudio,
  canEncodeVideo,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  VideoSampleSink,
} from "mediabunny";
import { drawFrame, type Picture } from "./draw";
import { openInput, openPicture, readAudio, UserError } from "./media";
import { loadFonts } from "./paint";
import { buildTimeline, type Segment } from "./timeline";
import { FPS, FRAME_H, FRAME_W, MAX_REEL_SECONDS, SAMPLE_RATE, type Clip, type Project } from "./types";

const VIDEO_QUALITY = new Quality({ bitrate: 8_000_000 });
const AUDIO_QUALITY = new Quality({ bitrate: 160_000 });
const SAMPLES_PER_FRAME = SAMPLE_RATE / FPS;
const AUDIO_FORMAT = { numberOfChannels: 2, sampleRate: SAMPLE_RATE, quality: AUDIO_QUALITY };

export interface ExportResult {
  blob: Blob;
  seconds: number;
  width: number;
  height: number;
}

/** Null when this browser can export, otherwise what to tell the person. */
export async function exportProblem(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext) {
    return "Recording and exporting need a secure (https) address. Open the https version of this page.";
  }
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") {
    return "This browser can't make videos. Open ReelStudio in an up-to-date Chrome, Edge, Safari or Firefox.";
  }
  const ok = await canEncodeVideo("avc", {
    width: FRAME_W,
    height: FRAME_H,
    quality: VIDEO_QUALITY,
  }).catch(() => false);
  return ok
    ? null
    : "This browser can't write MP4 video on this device. Open ReelStudio in Chrome, Edge or Safari.";
}

/** Sound for one segment, exactly as long as its picture, with the clicks at cuts faded out. */
export async function segmentAudio(segment: Segment, clips: ReadonlyMap<string, Clip>): Promise<AudioBuffer> {
  const length = segment.frames * SAMPLES_PER_FRAME;
  const { sound } = segment;
  const clip = sound && clips.get(sound.clipId);
  if (!clip?.hasAudio) {
    return new AudioBuffer({ numberOfChannels: 2, length, sampleRate: SAMPLE_RATE });
  }
  const buffer = await readAudio(clip.blob, sound?.start ?? 0, length, SAMPLE_RATE, 2);
  const fade = Math.min(480, Math.floor(length / 4));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < fade; i++) {
      data[i] *= i / fade;
      data[length - 1 - i] *= i / fade;
    }
  }
  return buffer;
}

export async function exportReel(options: {
  project: Project;
  clips: ReadonlyMap<string, Clip>;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}): Promise<ExportResult> {
  const { project, clips, signal, onProgress } = options;
  const problem = await exportProblem();
  if (problem) throw new UserError(problem);
  const timeline = buildTimeline(project, clips);
  if (timeline.frames === 0) throw new UserError("Add at least one shot before exporting.");
  if (timeline.seconds > MAX_REEL_SECONDS) {
    throw new UserError("Reels can be up to 3 minutes. Trim or remove a shot, then export again.");
  }
  await loadFonts();
  if (!(await canEncodeAudio("aac", AUDIO_FORMAT).catch(() => false))) {
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
  }

  const canvas = document.createElement("canvas");
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new UserError("This device is out of memory. Close some tabs and try again.");

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const picture = new CanvasSource(canvas, {
    codec: "avc",
    quality: VIDEO_QUALITY,
    keyFrameInterval: 2,
  });
  const sound = new AudioBufferSource({ codec: "aac", quality: AUDIO_QUALITY });
  output.addVideoTrack(picture, { frameRate: FPS });
  output.addAudioTrack(sound);

  try {
    await output.start();
    for (const segment of timeline.segments) {
      signal.throwIfAborted();
      const clip = segment.shot.clipId ? clips.get(segment.shot.clipId) : undefined;
      await sound.add(await segmentAudio(segment, clips));
      const add = async (i: number, pic: Picture | null) => {
        signal.throwIfAborted();
        drawFrame(ctx, segment, i, pic, project.style);
        const frame = segment.startFrame + i;
        await picture.add(frame / FPS, 1 / FPS);
        onProgress((frame + 1) / timeline.frames);
      };
      if (segment.kind === "clip" && clip) await eachFrame(segment, clip, add);
      else {
        const still = segment.kind === "scene" && segment.shot.picture ? clips.get(segment.shot.picture) : undefined;
        const pic = still ? await openPicture(still) : null;
        for (let i = 0; i < segment.frames; i++) await add(i, pic);
      }
    }
    picture.close();
    sound.close();
    await output.finalize();
  } catch (e) {
    if (output.state !== "finalized") await output.cancel().catch(() => undefined);
    if (signal.aborted || e instanceof UserError) throw e;
    console.error(e);
    throw new UserError(
      "The export stopped before it finished. Your edit is safe. Close other tabs and try again.",
    );
  }
  if (!target.buffer) throw new UserError("The export came out empty. Try again.");
  const blob = new Blob([target.buffer], { type: "video/mp4" });
  const checked = await inspect(blob, timeline.seconds);
  signal.throwIfAborted();
  return { blob, ...checked };
}

async function eachFrame(
  segment: Segment,
  clip: Clip,
  add: (i: number, pic: Picture | null) => Promise<void>,
): Promise<void> {
  const input = openInput(clip.blob);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("clip lost its video track");
    const first = await track.getFirstTimestamp();
    const times = Array.from({ length: segment.frames }, (_, i) =>
      // Aim at the middle of the output frame so rounding cannot pick the frame before.
      Math.max(first, Math.min(segment.sourceStart + (i + 0.5) / FPS, segment.sourceEnd - 0.5 / FPS)),
    );
    const still = document.createElement("canvas");
    const stillCtx = still.getContext("2d", { alpha: false });
    if (!stillCtx) throw new Error("no canvas");
    let i = 0;
    for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(times)) {
      if (sample) {
        if (still.width !== sample.displayWidth || still.height !== sample.displayHeight) {
          still.width = sample.displayWidth;
          still.height = sample.displayHeight;
        }
        // Applies the clip's rotation; the copy lets the decoder reuse its frame at once.
        sample.draw(stillCtx, 0, 0, still.width, still.height);
        sample.close();
      }
      await add(i++, { image: still, width: still.width, height: still.height });
    }
  } finally {
    input.dispose();
  }
}

/** Reopen the finished file, so "done" means a file that was actually checked. */
async function inspect(blob: Blob, expected: number): Promise<Omit<ExportResult, "blob">> {
  const input = openInput(blob);
  try {
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    const seconds = await input.computeDuration();
    const width = video ? await video.getDisplayWidth() : 0;
    const height = video ? await video.getDisplayHeight() : 0;
    if (!audio || width !== FRAME_W || height !== FRAME_H || Math.abs(seconds - expected) > 0.5) {
      throw new UserError("The exported file didn't pass our check. Please export again.");
    }
    return { seconds, width, height };
  } finally {
    input.dispose();
  }
}
