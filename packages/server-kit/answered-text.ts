import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib'

const DECODERS: Readonly<Record<string, (body: Uint8Array) => Uint8Array>> = {
  br: brotliDecompressSync,
  deflate: inflateSync,
  gzip: gunzipSync,
}

/**
 * What a text answer says. An app's `compression()` stands inside its router, so an answer read
 * around the router may already be encoded for the browser, however short it is.
 *
 * The answer itself stays unread. One in an encoding this does not know is an error.
 */
export async function answeredText(answer: Response): Promise<string> {
  let copy = answer.clone()
  let encoding = answer.headers.get('Content-Encoding')?.trim().toLowerCase()
  if (encoding === undefined || encoding === 'identity') return copy.text()
  let decode = DECODERS[encoding]
  if (decode === undefined) throw new Error(`An answer in an unknown encoding: ${encoding}`)
  return new TextDecoder().decode(decode(new Uint8Array(await copy.arrayBuffer())))
}
