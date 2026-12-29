import { createHash } from 'node:crypto'
import { createFsFileStorage } from 'remix/file-storage/fs'

/**
 * Where the signature's bytes live.
 *
 * The image used to be a `data:` URI in a TEXT column, which put a 500 kB PNG into the
 * database as ~667 kB of base64 — once in `settings`, once per distinct issuing party,
 * and once inside every `document_versions.snapshot`, because a snapshot is the whole
 * invoice as JSON and an invoice carries its issuer. A couple of hundred filed PDFs
 * would have taken the file into the hundreds of megabytes, and the nightly Drive
 * snapshot is built on the assumption of single-digit ones.
 *
 * So the bytes go on disk and the database keeps a key. `db/blobs/` rather than `tmp/`,
 * deliberately: `tmp/` holds things it is fine to lose, and the backup that matters has
 * to pick this directory up alongside the database.
 *
 * ## Keyed by content, like the party that references it
 *
 * The key is the sha256 of the bytes themselves, which means uploading the same PNG
 * twice is one file rather than two. That is the same reasoning `issuing_parties` is
 * built on, one level down — and it is what lets the served image be cached forever,
 * since a key can never point at different bytes than it did yesterday.
 */

const SIGNATURES_DIRECTORY = './db/blobs'

/** Anything that can hold the bytes. Narrowed to what this file actually asks of it. */
export type SignatureStore = {
  get(key: string): Promise<File | null> | File | null
  set(key: string, file: File): Promise<void> | void
}

let storage: SignatureStore | null = null

/**
 * The one store the process uses, opened on first use.
 *
 * Memoised rather than built at module level for the same reason `defaultRepository`
 * is: importing this file should not create a directory as a side effect. Every
 * function below takes a store so a test can pass a temporary one instead of writing
 * into the directory the running app is reading from.
 */
export function signatureStorage(): SignatureStore {
  storage ??= createFsFileStorage(SIGNATURES_DIRECTORY) as SignatureStore
  return storage
}

/** The key a given set of bytes will always be stored under. */
export function signatureKey(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/**
 * Files an uploaded signature and answers with its key.
 *
 * Writing the same bytes again is harmless — it lands on the same key with the same
 * content, so there is nothing to reconcile and no reason to check first.
 */
export async function storeSignature(
  bytes: Uint8Array,
  fileName: string,
  store: SignatureStore = signatureStorage(),
): Promise<string> {
  let key = signatureKey(bytes)

  await store.set(key, new File([bytes as BufferSource], fileName, { type: 'image/png' }))

  return key
}

/**
 * The stored file, or `null` when the key names nothing.
 *
 * A `File` rather than the bytes, because the one caller that serves it can hand it
 * straight to a `Response` and let it stream — a 500 kB PNG never has to be a buffer.
 */
export async function readSignatureFile(
  key: string,
  store: SignatureStore = signatureStorage(),
): Promise<File | null> {
  return (await store.get(key)) ?? null
}

/** The stored bytes, for the callers that need them in hand rather than on the wire. */
export async function readSignatureBytes(
  key: string,
  store: SignatureStore = signatureStorage(),
): Promise<Uint8Array | null> {
  let file = await readSignatureFile(key, store)

  return file === null ? null : new Uint8Array(await file.arrayBuffer())
}

/**
 * The signature as a `data:` URI.
 *
 * This is the form Google's HTML-to-PDF converter needs — it resolves no external
 * images — so the document template still gets a data URI. What changed is where it
 * comes from: built once at render time from the bytes on disk, rather than carried as
 * one in every row that mentions the issuer.
 */
export async function signatureDataUrl(
  key: string,
  store: SignatureStore = signatureStorage(),
): Promise<string | null> {
  let bytes = await readSignatureBytes(key, store)

  return bytes === null ? null : `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
}
