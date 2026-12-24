/**
 * A body as bytes, or `null` past `limit` of them: a request another app sent, or the answer of one
 * this app asked. A declared length over the limit is refused before a byte is read; a body
 * without one is read only as far as the limit, and the rest is cancelled.
 */
export async function readCappedBytes(
  message: Request | Response,
  limit: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  let declared = Number(message.headers.get('Content-Length') ?? 0)
  if (declared > limit) {
    await message.body?.cancel()
    return null
  }
  if (message.body === null) return new Uint8Array()
  let reader = message.body.getReader()
  let chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    let chunk = await reader.read()
    if (chunk.done) break
    let { value } = chunk
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  let bytes = new Uint8Array(size)
  let offset = 0
  for (let chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/** A body as UTF-8 text under the same limit, in bytes. */
export async function readCappedText(
  message: Request | Response,
  limit: number,
): Promise<string | null> {
  let bytes = await readCappedBytes(message, limit)
  return bytes === null ? null : Buffer.from(bytes.buffer).toString('utf8')
}
