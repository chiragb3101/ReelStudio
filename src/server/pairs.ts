import { randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";

/** How long a code on the screen can be scanned. */
export const PAIR_MS = 10 * 60_000;

/** Holds what two devices need to find each other: an offer, and the one answer to it. */
export interface Pairs {
  offer: (sdp: string) => Promise<string>;
  /** Null once it has been answered, or is too old. */
  read: (code: string) => Promise<string | null>;
  /** False when somebody else was first. */
  answer: (code: string, sdp: string) => Promise<boolean>;
  answered: (code: string) => Promise<string | null>;
}

const newCode = () => randomBytes(16).toString("base64url");

export class MemoryPairs implements Pairs {
  private readonly open = new Map<string, { offer: string; answer: string | null; ends: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  private find(code: string) {
    const pair = this.open.get(code);
    return pair && pair.ends > this.now() ? pair : undefined;
  }
  async offer(sdp: string) {
    for (const [code, p] of this.open) if (p.ends <= this.now()) this.open.delete(code);
    // Oldest first: a flood of offers costs memory once, not for ever.
    for (const code of this.open.keys()) {
      if (this.open.size < 2000) break;
      this.open.delete(code);
    }
    const code = newCode();
    this.open.set(code, { offer: sdp, answer: null, ends: this.now() + PAIR_MS });
    return code;
  }
  async read(code: string) {
    const pair = this.find(code);
    return pair && pair.answer === null ? pair.offer : null;
  }
  async answer(code: string, sdp: string) {
    const pair = this.find(code);
    if (!pair || pair.answer !== null) return false;
    pair.answer = sdp;
    return true;
  }
  async answered(code: string) {
    return this.find(code)?.answer ?? null;
  }
}

class RedisPairs implements Pairs {
  constructor(private readonly redis: Redis) {}
  private readonly at = (code: string, what: "offer" | "answer") => `reelstudio:pair:${code}:${what}`;
  async offer(sdp: string) {
    const code = newCode();
    await this.redis.set(this.at(code, "offer"), { sdp }, { px: PAIR_MS });
    return code;
  }
  private async get(code: string, what: "offer" | "answer") {
    return (await this.redis.get<{ sdp: string }>(this.at(code, what)))?.sdp ?? null;
  }
  async read(code: string) {
    return (await this.get(code, "answer")) ? null : this.get(code, "offer");
  }
  async answer(code: string, sdp: string) {
    if (!(await this.get(code, "offer"))) return false;
    return (await this.redis.set(this.at(code, "answer"), { sdp }, { px: PAIR_MS, nx: true })) === "OK";
  }
  answered(code: string) {
    return this.get(code, "answer");
  }
}

const memory = new MemoryPairs();
/** Null where two requests may meet two servers that share nothing. */
export function pairs(): Pairs | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new RedisPairs(new Redis({ url, token }));
  return process.env.VERCEL ? null : memory;
}
