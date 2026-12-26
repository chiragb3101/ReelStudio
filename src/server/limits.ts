import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const HOUR = 3_600_000;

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
    perVisitorPerHour: read(env.AI_LIMIT_PER_VISITOR_HOUR, 20),
    perDay: read(env.AI_LIMIT_PER_DAY, 500),
  };
}

/** Fixed windows in this process's memory. On serverless each instance counts its own. */
export class MemoryLimiter {
  private readonly counts = new Map<string, { used: number; resets: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  take(key: string, limit: number, windowMs: number): boolean {
    const now = this.now();
    if (this.counts.size > 5000) {
      for (const [k, c] of this.counts) if (c.resets <= now) this.counts.delete(k);
    }
    const count = this.counts.get(key);
    if (!count || count.resets <= now) {
      if (limit <= 0) return false;
      this.counts.set(key, { used: 1, resets: now + windowMs });
      return true;
    }
    if (count.used >= limit) return false;
    count.used++;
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

export async function checkLimits(visitor: string): Promise<Verdict> {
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
    if (!allowed(await one.limit(visitor))) return "visitor";
    const all = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(perDay, "1 d"),
      prefix: "reelstudio:all",
    });
    return allowed(await all.limit("all")) ? "ok" : "everyone";
  }
  if (!memory.take(`v:${visitor}`, perVisitorPerHour, HOUR)) return "visitor";
  return memory.take("all", perDay, 24 * HOUR) ? "ok" : "everyone";
}
