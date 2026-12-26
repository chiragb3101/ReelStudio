/** The body, or null once it passes the limit, without reading the rest. */
export async function readUpToBytes(message: Request | Response, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(message.headers.get("content-length")) > limit) {
    await message.body?.cancel();
    return null;
  }
  const reader = message.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.byteLength;
  }
  return whole;
}

export async function readUpTo(message: Request | Response, limit: number): Promise<string | null> {
  const bytes = await readUpToBytes(message, limit);
  return bytes && new TextDecoder().decode(bytes);
}
