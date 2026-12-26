import { planOrder, type PlansState } from "@/core/plans";
import { fromHere, isLocal, PLAN_COOKIE, plansFor, signIn } from "@/server/own-plan";
import { fail, sameSite } from "@/server/visitor";

const say = (result: PlansState, headers: Record<string, string> = {}) =>
  Response.json({ result }, { headers: { "Cache-Control": "no-store", ...headers } });

export const GET = async (request: Request) => say(await plansFor(request, true));

/** Choose which plan writes, or sign in to one. */
export async function POST(request: Request) {
  if (!isLocal() || !fromHere(request) || !sameSite(request)) return fail(403, "This only works when ReelStudio runs on your own computer.");
  const order = planOrder.safeParse(await request.json().catch(() => null));
  if (!order.success) return fail(400, "That request didn't make sense. Reload the page and try again.");
  const { plan } = order.data;
  if (order.data.do === "signIn") signIn(plan);
  const now = await plansFor(request, order.data.do === "use");
  const ready = now.plans.some((p) => p.id === plan && p.signedIn);
  return say(order.data.do === "use" && ready ? { ...now, using: plan } : now, {
    "Set-Cookie": `${PLAN_COOKIE}=${plan}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict`,
  });
}
