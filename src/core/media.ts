import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
} from "mediabunny";
import { newId } from "./project";
import type { Picture } from "./draw";
import type { Clip } from "./types";

/** An error whose message is written for the person using the app. */
export class UserError extends Error {}

const MAX_CLIP_BYTES = 2 * 1024 ** 3;
const MAX_CLIP_SECONDS = 15 * 60;

export function openInput(blob: Blob): Input {
  return new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
}

/**
 * Browser recordings lack a duration and an index, which makes them slow or
 * impossible to seek. Repackage them without re-encoding.
 */
async function repackage(blob: Blob): Promise<Blob> {
  const input = openInput(blob);
  try {
    const target = new BufferTarget();
    const conversion = await Conversion.init({
      input,
      output: new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target }),
    });
    if (!conversion.isValid || conversion.discardedTracks.length > 0) return blob;
    await conversion.execute();
    return target.buffer ? new Blob([target.buffer], { type: "video/mp4" }) : blob;
  } catch {
    return blob;
  } finally {
    input.dispose();
  }
}

async function toJpeg(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob | null> {
  if (canvas instanceof HTMLCanvasElement) {
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  }
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 });
}

/** Check that a file can really be edited and exported here, before it is accepted. */
export async function importClip(
  file: Blob,
  options: { projectId: string; name: string; recorded: boolean },
): Promise<Clip> {
  if (file.size === 0) {
    throw new UserError("That video is empty. Try recording or choosing it again.");
  }
  if (file.size > MAX_CLIP_BYTES) {
    throw new UserError("That video is over 2 GB. Trim it on your device first, then add it here.");
  }
  const blob = options.recorded ? await repackage(file) : file;
  const input = openInput(blob);
  try {
    const video = await input.getPrimaryVideoTrack().catch(() => {
      throw new UserError("This file isn't a video we can read. MP4, MOV and WebM all work.");
    });
    if (!video) throw new UserError("There's no picture in this file. Choose a video instead.");
    if (!(await video.canDecode())) {
      const codec = await video.getCodec();
      throw new UserError(
        codec === "hevc"
          ? "This browser can't open HEVC video, the iPhone's “High Efficiency” format. Open ReelStudio in Safari or Chrome, or set iPhone Settings › Camera › Formats to “Most Compatible” and film again."
          : "This browser can't open this kind of video. Try Chrome or Safari, or save the clip as an MP4 (H.264) and add it again.",
      );
    }
    const duration = await video.computeDuration();
    if (!(duration > 0.2)) {
      throw new UserError("That clip is too short to use. Hold the shot for at least a second.");
    }
    if (duration > MAX_CLIP_SECONDS) {
      throw new UserError("That video is over 15 minutes. Trim it on your device first.");
    }
    const audio = await input.getPrimaryAudioTrack();
    const width = await video.getDisplayWidth();
    const height = await video.getDisplayHeight();

    let poster: Blob | null = null;
    const frame = await grabFrame(blob, Math.min(0.5, duration / 2), 320);
    if (!frame) throw new UserError("We couldn't read a picture from this clip. Try another file.");
    poster = await toJpeg(frame);

    return {
      id: newId(),
      projectId: options.projectId,
      blob,
      name: options.name,
      duration,
      width,
      height,
      hasAudio: audio !== null,
      poster,
    };
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error(e);
    throw new UserError("We couldn't open that video. It may be damaged; try another copy.");
  } finally {
    input.dispose();
  }
}

/** One frame of a clip, upright, scaled to the given width. */
export async function grabFrame(
  blob: Blob,
  time: number,
  width?: number,
): Promise<HTMLCanvasElement | OffscreenCanvas | null> {
  const input = openInput(blob);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const first = await track.getFirstTimestamp();
    const sink = new CanvasSink(track, width ? { width } : {});
    const found = await sink.getCanvas(Math.max(first, time));
    return found?.canvas ?? null;
  } finally {
    input.dispose();
  }
}

const pictures = new WeakMap<Clip, Promise<Picture | null>>();

/** A stored picture, decoded once. Null if this browser cannot read it: the scene still works without. */
export function openPicture(clip: Clip): Promise<Picture | null> {
  let found = pictures.get(clip);
  if (!found) {
    found = createImageBitmap(clip.blob).then(
      (image) => ({ image, width: image.width, height: image.height }),
      (e: unknown) => {
        console.error(e);
        return null;
      },
    );
    pictures.set(clip, found);
  }
  return found;
}

const fromBase64 = (data: string, type: string) =>
  new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type });

/** Keep a picture the app made. */
export async function importPicture(data: string, type: string, projectId: string): Promise<Clip> {
  const blob = fromBase64(data, type);
  const image = await createImageBitmap(blob).catch(() => {
    throw new UserError("The picture came back broken. Try again.");
  });
  const { width, height } = image;
  image.close();
  return { id: newId(), kind: "picture", projectId, blob, name: "Picture", duration: 0, width, height, hasAudio: false, poster: blob };
}

/** Longest side a picture is kept at: twice the reel's width is enough to zoom into. */
const MAX_PICTURE = 2160;

/** Take in somebody's own picture, such as a screenshot. */
export async function importImage(file: Blob, name: string, projectId: string): Promise<Clip> {
  const image = await createImageBitmap(file).catch(() => {
    throw new UserError("This browser can't open that picture. A screenshot, PNG or JPEG works.");
  });
  const scale = Math.min(1, MAX_PICTURE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  let blob: Blob = file;
  if (scale < 1) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(image, 0, 0, width, height);
    // PNG keeps the lettering of a screenshot sharp.
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!small) throw new UserError("That picture is too large for this device. Crop it, then add it again.");
    blob = small;
  }
  image.close();
  return { id: newId(), kind: "picture", projectId, blob, name, duration: 0, width, height, hasAudio: false, poster: blob };
}

/** Keep a voice the person recorded. */
export async function importRecording(recording: Blob, projectId: string): Promise<Clip> {
  return voiceClip(await repackage(recording), projectId, "Your voice");
}

/** Keep a voice the app made. */
export async function importVoice(data: string, type: string, projectId: string): Promise<Clip> {
  return voiceClip(fromBase64(data, type), projectId, "Voice");
}

/** Keep a track the app had made. */
export async function importTrack(data: string, type: string, projectId: string): Promise<Clip> {
  return { ...(await voiceClip(fromBase64(data, type), projectId, "Made for this reel")), kind: "music" };
}

/** Take in somebody's own track. A video works too: only its sound is used. */
export async function importMusic(file: Blob, name: string, projectId: string): Promise<Clip> {
  if (file.size > 60 * 1024 ** 2) throw new UserError("That track is over 60 MB. An MP3 or M4A of the song works.");
  const clip = await voiceClip(file, projectId, name).catch(() => {
    throw new UserError("This browser can't read that file. An MP3, M4A or WAV works.");
  });
  return { ...clip, kind: "music" };
}

async function voiceClip(blob: Blob, projectId: string, name: string): Promise<Clip> {
  const input = openInput(blob);
  try {
    const duration = await input.computeDuration();
    if (!(duration > 0.1)) throw new Error("no sound");
    return { id: newId(), kind: "voice", projectId, blob, name, duration, width: 0, height: 0, hasAudio: true, poster: null };
  } catch (e) {
    console.error(e);
    throw new UserError("That voice can't be read. Try again.");
  } finally {
    input.dispose();
  }
}

/** Decode [start, end) of a clip's audio, resampled. Silence where there is none. */
export async function readAudio(
  blob: Blob,
  start: number,
  frames: number,
  sampleRate: number,
  channels: number,
): Promise<AudioBuffer> {
  const mix = new OfflineAudioContext(channels, frames, sampleRate);
  const end = start + frames / sampleRate;
  const place = (buffer: AudioBuffer, timestamp: number) => {
    const node = mix.createBufferSource();
    node.buffer = buffer;
    node.connect(mix.destination);
    const at = timestamp - start;
    if (at >= 0) node.start(at);
    else if (-at < buffer.duration) node.start(0, -at);
  };

  const input = openInput(blob);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (track) {
      if (await track.canDecode()) {
        for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(start, end)) {
          place(buffer, timestamp);
        }
      } else {
        // Safari before 26 has no AudioDecoder, but Web Audio can still read the file.
        const probe = new OfflineAudioContext(channels, 1, sampleRate);
        let whole: AudioBuffer;
        try {
          whole = await probe.decodeAudioData(await blob.arrayBuffer());
        } catch {
          throw new UserError(
            "This browser can't read the sound in one of your clips. Try Chrome or a newer Safari.",
          );
        }
        place(whole, 0);
      }
    }
  } finally {
    input.dispose();
  }
  return mix.startRendering();
}

/** Peak levels for drawing a waveform, 0 to 1. */
export function waveform(samples: Float32Array, bars: number): number[] {
  const size = Math.max(1, Math.floor(samples.length / bars));
  const peaks = Array.from({ length: bars }, (_, b) => {
    let peak = 0;
    for (let i = b * size; i < Math.min(samples.length, (b + 1) * size); i += 4) {
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    return peak;
  });
  const max = Math.max(...peaks, 0.05);
  return peaks.map((p) => p / max);
}
