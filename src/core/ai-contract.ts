import { z } from "zod";
import { TONES } from "./types";

/** Shared by the API route and the client, so the two cannot drift apart. */
export const aiRequest = z.discriminatedUnion("task", [
  z.object({
    task: z.literal("draft"),
    idea: z.string().trim().min(3).max(4000),
    tone: z.enum(TONES),
  }),
  z.object({
    task: z.literal("rewrite"),
    line: z.string().trim().min(1).max(600),
    how: z.enum(["shorter", "punchier", "plainer"]),
    script: z.array(z.string().max(600)).max(20),
    tone: z.enum(TONES),
  }),
  z.object({
    task: z.literal("post"),
    script: z.array(z.string().max(600)).min(1).max(20),
    tone: z.enum(TONES),
  }),
]);
export type AiRequest = z.infer<typeof aiRequest>;

export const aiResults = {
  draft: z.object({
    shots: z
      .array(z.object({ line: z.string().min(1), direction: z.string() }))
      .min(2)
      .max(10),
  }),
  rewrite: z.object({ line: z.string().min(1) }),
  post: z.object({ text: z.string().min(1) }),
} as const;

export type AiResult<T extends AiRequest["task"]> = z.infer<(typeof aiResults)[T]>;
