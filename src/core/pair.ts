import { z } from "zod";
import { call } from "./ai";
import { UserError } from "./media";
import { ANGLES, LAYOUTS, ROLES } from "./types";

/*
 * A phone as the camera of a reel that is open on a computer. Takes go straight from one to the other over a
 * WebRTC data channel; the server only passes on how the two can find each other.
 */

export const MAX_SDP = 16_000;
const sdp = z.string().min(20).max(MAX_SDP);
/** 128 random bits. It travels in the part of the address that browsers never send to a server. */
export const pairCode = z.string().regex(/^[\w-]{22}$/);
export const pairAsk = z.discriminatedUnion("do", [
  z.object({ do: z.literal("offer"), sdp }),
  z.object({ do: z.literal("read"), code: pairCode }),
  z.object({ do: z.literal("answer"), code: pairCode, sdp }),
  z.object({ do: z.literal("wait"), code: pairCode }),
]);
export type PairAsk = z.infer<typeof pairAsk>;

const ice = z.array(z.object({ urls: z.union([z.string(), z.array(z.string())]), username: z.string().optional(), credential: z.string().optional() }));
export const pairState = z.object({
  available: z.boolean(),
  /** Where the phone goes. Empty means this same site. */
  site: z.string(),
  ice,
});
export type PairState = z.infer<typeof pairState>;
export const pairCreated = z.object({ code: pairCode });
export const pairSdp = z.object({ sdp: sdp.nullable() });

/** One shot, as much of it as somebody needs to film it. */
const phoneShot = z.object({
  id: z.string().max(100),
  line: z.string().max(5000),
  direction: z.string().max(5000),
  role: z.enum(ROLES).optional(),
  angle: z.enum(ANGLES).optional(),
  layout: z.enum(LAYOUTS).optional(),
  filmed: z.boolean(),
  n: z.number(),
});
export type PhoneShot = z.infer<typeof phoneShot>;
export const PHASES = ["list", "opening", "ready", "countdown", "recording", "processing", "review", "saving", "failed"] as const;
export type Phase = (typeof PHASES)[number];

/** What the computer says. */
const toPhone = z.discriminatedUnion("t", [
  z.object({ t: z.literal("reel"), shots: z.array(phoneShot).max(200) }),
  /** The record button, pressed on the computer. */
  z.object({ t: z.literal("press") }),
  z.object({ t: z.literal("got"), id: z.string() }),
  z.object({ t: z.literal("refused"), id: z.string(), why: z.string().max(500) }),
  z.object({ t: z.literal("note"), id: z.string(), score: z.number(), again: z.boolean(), text: z.string().max(500) }),
]);
/** What the phone says. After `file` come its bytes. */
const toComputer = z.discriminatedUnion("t", [
  z.object({ t: z.literal("at"), id: z.string().max(100), phase: z.enum(PHASES) }),
  z.object({ t: z.literal("file"), id: z.string().max(100), type: z.string().regex(/^video\/[\w.+-]+/).max(200), size: z.number().int().min(1).max(1_500_000_000) }),
]);
export type ToPhone = z.infer<typeof toPhone>;
export type ToComputer = z.infer<typeof toComputer>;

const post = <T>(ask: PairAsk, shape: z.ZodType<T>, signal: AbortSignal) =>
  call("/api/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ask), signal }, shape);
export const pairing = (signal?: AbortSignal) => call("/api/pair", signal ? { signal } : {}, pairState);

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(new DOMException("stopped", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });

/** The description with every address found so far in it, so one message each way is enough. */
async function described(peer: RTCPeerConnection): Promise<string> {
  if (peer.iceGatheringState !== "complete") {
    await new Promise<void>((resolve) => {
      const done = () => {
        if (peer.iceGatheringState !== "complete") return;
        clearTimeout(timer);
        resolve();
      };
      // A server that does not answer must not hold up two devices on the same Wi-Fi.
      const timer = setTimeout(resolve, 3000);
      peer.addEventListener("icegatheringstatechange", done);
    });
  }
  const text = peer.localDescription?.sdp;
  if (!text) throw new UserError("This browser can’t connect to another device.");
  return text;
}

const CHUNK = 32 * 1024;
/** More than this waiting to go out, and sending pauses. */
const FULL = 4 * 1024 * 1024;

/** The open line between the two, for whichever side this is. */
export class Line<In, Out> {
  private readonly listeners = new Set<(message: In) => void>();
  private incoming: { parts: ArrayBuffer[]; left: number; type: string; id: string } | null = null;
  private onFile: ((id: string, file: Blob) => void) | null = null;
  onClose: (() => void) | null = null;

  constructor(
    private readonly peer: RTCPeerConnection,
    private readonly channel: RTCDataChannel,
    private readonly shape: z.ZodType<In>,
  ) {
    channel.binaryType = "arraybuffer";
    channel.bufferedAmountLowThreshold = FULL / 2;
    channel.onmessage = (e: MessageEvent<unknown>) => this.receive(e.data);
    channel.onclose = () => this.close();
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "failed" || peer.connectionState === "closed") this.close();
    };
  }

  get open() {
    return this.channel.readyState === "open";
  }

  private receive(data: unknown) {
    if (data instanceof ArrayBuffer) {
      const file = this.incoming;
      if (!file) return;
      file.parts.push(data);
      file.left -= data.byteLength;
      if (file.left > 0) return;
      this.incoming = null;
      this.onFile?.(file.id, new Blob(file.parts, { type: file.type }));
      return;
    }
    if (typeof data !== "string" || data.length > 500_000) return;
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    // Only what this side expects: the other device may run an older version of the app.
    const read = this.shape.safeParse(message);
    if (!read.success) return;
    const said: unknown = read.data;
    const file = toComputer.safeParse(said).data;
    if (file?.t === "file") this.incoming = { parts: [], left: file.size, type: file.type, id: file.id };
    for (const l of this.listeners) l(read.data);
  }

  listen(listener: (message: In) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Hands every file that arrives to one receiver. */
  takeFiles(receive: (id: string, file: Blob) => void) {
    this.onFile = receive;
    return () => {
      this.onFile = null;
    };
  }

  send(message: Out) {
    if (this.open) this.channel.send(JSON.stringify(message));
  }

  /** The bytes of a file whose `file` message has just been sent. */
  async sendBytes(file: Blob) {
    for (let at = 0; at < file.size; at += CHUNK) {
      const part = await file.slice(at, at + CHUNK).arrayBuffer();
      if (!this.open) throw new UserError("The connection to your computer was lost.");
      if (this.channel.bufferedAmount > FULL) {
        await new Promise<void>((resolve) => {
          const go = () => {
            this.channel.removeEventListener("bufferedamountlow", go);
            this.channel.removeEventListener("close", go);
            resolve();
          };
          this.channel.addEventListener("bufferedamountlow", go);
          this.channel.addEventListener("close", go);
        });
        if (!this.open) throw new UserError("The connection to your computer was lost.");
      }
      this.channel.send(part);
    }
  }

  close() {
    const tell = this.onClose;
    this.onClose = null;
    this.channel.onclose = null;
    this.peer.onconnectionstatechange = null;
    this.peer.close();
    tell?.();
  }
}
export type ComputerLine = Line<ToComputer, ToPhone>;
export type PhoneLine = Line<ToPhone, ToComputer>;

const opened = (channel: RTCDataChannel, signal: AbortSignal, ms: number) =>
  new Promise<void>((resolve, reject) => {
    if (channel.readyState === "open") return resolve();
    const timer = setTimeout(() => reject(new UserError("The two devices couldn’t reach each other. Put both on the same Wi-Fi and try again.")), ms);
    channel.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    });
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("stopped", "AbortError"));
    });
  });

/** The computer's side: shows the address for the phone, then waits for it. */
export async function awaitPhone(state: PairState, onAddress: (url: string) => void, signal: AbortSignal): Promise<ComputerLine> {
  if (typeof RTCPeerConnection === "undefined") throw new UserError("This browser can’t connect to another device.");
  const peer = new RTCPeerConnection({ iceServers: state.ice as RTCIceServer[] });
  try {
    const channel = peer.createDataChannel("reel");
    await peer.setLocalDescription(await peer.createOffer());
    const { code } = await post({ do: "offer", sdp: await described(peer) }, pairCreated, signal);
    onAddress(`${state.site || location.origin}/phone#${code}`);
    for (;;) {
      await pause(1500, signal);
      const { sdp } = await post({ do: "wait", code }, pairSdp, signal);
      if (!sdp) continue;
      await peer.setRemoteDescription({ type: "answer", sdp });
      break;
    }
    await opened(channel, signal, 20_000);
    return new Line(peer, channel, toComputer);
  } catch (e) {
    peer.close();
    throw e;
  }
}

/** The phone's side, with the code it scanned. */
export async function joinComputer(code: string, signal: AbortSignal): Promise<PhoneLine> {
  if (typeof RTCPeerConnection === "undefined") throw new UserError("This browser can’t connect to your computer. Open the link in Safari or Chrome.");
  const { ice } = await pairing(signal);
  const { sdp } = await post({ do: "read", code }, pairSdp, signal);
  if (!sdp) throw new UserError("That code has been used or is too old. Scan the new one on your computer.");
  const peer = new RTCPeerConnection({ iceServers: ice as RTCIceServer[] });
  try {
    const arrives = new Promise<RTCDataChannel>((resolve) => (peer.ondatachannel = (e) => resolve(e.channel)));
    await peer.setRemoteDescription({ type: "offer", sdp });
    await peer.setLocalDescription(await peer.createAnswer());
    await post({ do: "answer", code, sdp: await described(peer) }, z.object({ ok: z.literal(true) }), signal);
    const channel = await Promise.race([
      arrives,
      pause(25_000, signal).then(() => {
        throw new UserError("Your phone couldn’t reach your computer. Put both on the same Wi-Fi and scan again.");
      }),
    ]);
    const line = new Line<ToPhone, ToComputer>(peer, channel, toPhone);
    await opened(channel, signal, 20_000);
    return line;
  } catch (e) {
    peer.close();
    throw e;
  }
}
