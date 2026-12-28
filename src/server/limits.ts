import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { AiRequest } from "@/core/ai-contract";

const HOUR = 3_600_000;

/** What each request costs us, in US cents, rounded up. Limits are counted in these. */
export const CENTS: Record<AiRequest["task"], number> = {
  questions: 1,
  outline: 1,
  direct: 1,
  /** Includes looking facts up on the web. */
  script: 5,
  plan: 4,
  heroes: 1,
  rewrite: 1,
  openings: 1,
  post: 1,
  scene: 5,
  coach: 2,
  review: 4,
  music: 5,
  voice: 1,
  /** The least; reading is paid by the letter, see costOf. */
  speak: 2,
  picture: 1,
};
export const costOf = (r: AiRequest): number => {
  if (r.task === "speak") return Math.max(CENTS.speak, Math.ceil(r.line.length / 40));
  // Looking a scene over mostly reads; writing one is what costs.
  if (r.task === "scene" && r.now && !r.ask && r.frames.length) return 3;
  // A first draft is written, and then edited.
  if (r.task === "script" && !r.lines.length) return CENTS.script + 3;
  return CENTS[r.task];
};
/** Copying a voice costs little, but the account holds only so many. */
export const COPY_CENTS = 15;

export interface Limits {
  perVisitorPerHour: number;
  perDay: number;
}

export function limitsFromEnv(env: Record<string, string | undefined>): Limits {
  const read = (v: string | undefined, fallback: number) => {
    const n = Number(v);
    return v?.trim() && Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  return {
    perVisitorPerHour: read(env.AI_CENTS_PER_VISITOR_HOUR, 250),
    perDay: read(env.AI_CENTS_PER_DAY, 500),
  };
}

/** Fixed windows in this process's memory. On serverless each instance counts its own. */
export class MemoryLimiter {
  private readonly counts = new Map<string, { used: number; resets: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  take(key: string, limit: number, windowMs: number, amount = 1): boolean {
    const now = this.now();
    if (this.counts.size > 5000) {
      for (const [k, c] of this.counts) if (c.resets <= now) this.counts.delete(k);
    }
    const count = this.counts.get(key);
    if (!count || count.resets <= now) {
      if (amount > limit) return false;
      this.counts.set(key, { used: amount, resets: now + windowMs });
      return true;
    }
    if (count.used + amount > limit) return false;
    count.used += amount;
    return true;
  }
}

const memory = new MemoryLimiter();

/** The Upstash client says yes when Redis is too slow to answer. For spending, that has to be a no. */
export function allowed(response: { success: boolean; reason?: string }): boolean {
  if (response.reason === "timeout") throw new Error("rate limiter timed out");
  return response.success;
}

export type Verdict = "ok" | "visitor" | "everyone";

export async function checkLimits(visitor: string, cents: number): Promise<Verdict> {
  const { perVisitorPerHour, perDay } = limitsFromEnv(process.env);
  if (perVisitorPerHour === 0 || perDay === 0) return "everyone";
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const redis = new Redis({ url, token });
    const one = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(perVisitorPerHour, "1 h"),
      prefix: "reelstudio:visitor",
    });
    if (!allowed(await one.limit(visitor, { rate: cents }))) return "visitor";
    const all = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(perDay, "1 d"),
      prefix: "reelstudio:all",
    });
    return allowed(await all.limit("all", { rate: cents })) ? "ok" : "everyone";
  }
  if (!memory.take(`v:${visitor}`, perVisitorPerHour, HOUR, cents)) return "visitor";
  return memory.take("all", perDay, 24 * HOUR, cents) ? "ok" : "everyone";
}
