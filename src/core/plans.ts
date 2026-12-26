import { z } from "zod";

/** Subscriptions a person may already pay for, used through that company's own program on their computer. */
export const PLANS = ["claude", "chatgpt"] as const;
export type Plan = (typeof PLANS)[number];
export const PLAN_NAMES: Record<Plan, string> = { claude: "Claude", chatgpt: "ChatGPT" };

export const plansState = z.object({
  /** ReelStudio runs on this person's own computer. Only then can it use their plan. */
  local: z.boolean(),
  using: z.enum(PLANS).nullable(),
  plans: z.array(z.object({ id: z.enum(PLANS), installed: z.boolean(), signedIn: z.boolean() })),
});
export type PlansState = z.infer<typeof plansState>;
export const planOrder = z.object({ do: z.enum(["use", "signIn"]), plan: z.enum(PLANS) });
