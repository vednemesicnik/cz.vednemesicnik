/**
 * A body as bytes, or `null` past `limit` of them: a request another app sent, or the answer of one
 * this app asked. A declared length over the limit is refused before a byte is read; a body
 * without one is read only as far as the limit, and the rest is cancelled.
 */
export async function readCappedBytes(
  message: Request | Response,
  limit: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  let read = await readBytes(message, limit)
  return read === 'too-large' ? null : read
}

/**
 * A file a person sends, under the same limit and in the time given: `too-large` past the limit,
 * `cut` when the body broke off or had not arrived by the deadline, so a stalled upload does not
 * hold its place for ever.
 */
export async function readUploadedBytes(
  request: Request,
  { deadlineMs, limit }: { deadlineMs: number; limit: number },
): Promise<Uint8Array<ArrayBuffer> | 'cut' | 'too-large'> {
  let deadline = new AbortController()
  let timer = setTimeout(() => deadline.abort(), deadlineMs)
  try {
    return await readBytes(request, limit, deadline.signal)
  } catch {
    return 'cut'
  } finally {
    clearTimeout(timer)
  }
}

async function readBytes(
  message: Request | Response,
  limit: number,
  deadline?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer> | 'too-large'> {
  let declared = Number(message.headers.get('Content-Length') ?? 0)
  if (declared > limit) {
    await message.body?.cancel()
    return 'too-large'
  }
  if (message.body === null) return new Uint8Array()
  let reader = message.body.getReader()
  deadline?.addEventListener('abort', () => void reader.cancel().catch(() => undefined))
  let chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    let chunk = await reader.read()
    deadline?.throwIfAborted()
    if (chunk.done) break
    let { value } = chunk
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return 'too-large'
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
