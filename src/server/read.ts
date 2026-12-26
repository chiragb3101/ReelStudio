/** The body as text, or null once it passes the limit, without reading the rest. */
export async function readUpTo(message: Request | Response, limit: number): Promise<string | null> {
  if (Number(message.headers.get("content-length")) > limit) {
    await message.body?.cancel();
    return null;
  }
  const reader = message.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}
