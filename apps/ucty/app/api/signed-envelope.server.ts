import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * The other half of `signEnvelope` (`@vednemesicnik/server-kit/signed-envelope.server.ts`): an
 * envelope `{ timestamp, payload, signature }` another app's server sends, where `timestamp` is
 * Unix seconds and `signature` is HMAC-SHA256 of `${timestamp}.${payload}` in hex. It stays in
 * Účty until a second app verifies one, and then moves into the kit beside its signer.
 */

/** An app that may call the status API, by the name its secret carries (`schuzky`). */
export type StatusCaller = { name: string; secret: string }

export type VerifiedEnvelope =
  | { ok: true; caller: string; payload: string }
  /* Why is never told apart: an unreadable envelope, a stale one and a wrong key look alike. */
  | { ok: false }

/* How far a call's own clock may be from Účty's, either way (security § The status API). */
const WINDOW_SECONDS = 300

/**
 * Finds the caller whose secret signed the envelope. The payload is returned as the string that
 * was signed and is never parsed here, so nothing of an unsigned call is read.
 *
 * @param body The request's body, already cut at the API's size limit.
 * @param callers Every configured caller; none refuses every envelope.
 * @param at The instant the call arrived.
 * @returns The caller and the signed payload, or a refusal.
 */
export function verifyEnvelope(
  body: string,
  callers: readonly StatusCaller[],
  at: Temporal.Instant,
): VerifiedEnvelope {
  let envelope: unknown
  try {
    envelope = JSON.parse(body)
  } catch {
    return { ok: false }
  }
  if (typeof envelope !== 'object' || envelope === null) return { ok: false }
  let { payload, signature, timestamp } = envelope as Record<string, unknown>
  if (!Number.isSafeInteger(timestamp) || typeof payload !== 'string') return { ok: false }
  if (typeof signature !== 'string') return { ok: false }
  if (Math.abs(at.epochMilliseconds / 1000 - (timestamp as number)) > WINDOW_SECONDS) {
    return { ok: false }
  }

  let given = Buffer.from(signature, 'hex')
  for (let caller of callers) {
    let expected = createHmac('sha256', caller.secret).update(`${timestamp}.${payload}`).digest()
    if (given.length === expected.length && timingSafeEqual(given, expected)) {
      return { ok: true, caller: caller.name, payload }
    }
  }
  return { ok: false }
}
