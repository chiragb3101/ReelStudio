import { createHmac, timingSafeEqual } from "node:crypto";

/** Marks something as made by this server, so it can be handed out and trusted when it comes back. */
export const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64url");

export function signed(secret: string, text: string, sig: string): boolean {
  const a = Buffer.from(sign(secret, text));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
