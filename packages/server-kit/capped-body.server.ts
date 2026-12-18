/**
 * A body as text, or `null` past `limit` bytes: a request another app sent, or the answer of one
 * this app asked. A declared length over the limit is refused before a byte is read; a body
 * without one is read only as far as the limit, and the rest is cancelled.
 */
export async function readCappedText(
  message: Request | Response,
  limit: number,
): Promise<string | null> {
  let declared = Number(message.headers.get('Content-Length') ?? 0)
  if (declared > limit) {
    await message.body?.cancel()
    return null
  }
  if (message.body === null) return ''
  let reader = message.body.getReader()
  let chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    let chunk = await reader.read()
    if (chunk.done) return Buffer.concat(chunks).toString('utf8')
    let { value } = chunk
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
}
