import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * How the app signs a call to an Apps Script web app, the Mailer, a job's `doPost` or another
 * app's server: `payload` is the request serialised once and signed as that exact string,
 * `signature` is HMAC-SHA256 of `${timestamp}.${payload}` under the secret, which itself never
 * leaves the app. A script reads it with `Toolkit.readSignedRequest`, an app with
 * `verifyEnvelope`, and both refuse a request more than five minutes off.
 */
export function signEnvelope(
  secret: string,
  payload: string,
  timestamp: number,
): { payload: string; signature: string; timestamp: number } {
  let signature = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex')
  return { payload, signature, timestamp }
}

/** An app that may send an envelope, by the name its secret carries (`schuzky`). */
export type EnvelopeCaller = { name: string; secret: string }

export type VerifiedEnvelope =
  | { ok: true; caller: string; payload: string }
  /* Why is never told apart: an unreadable envelope, a stale one and a wrong key look alike. */
  | { ok: false }

/**
 * How far a call's own clock may be from the receiver's, either way; so also how long after its
 * signing a call still on its way may be acted on.
 */
export const ENVELOPE_WINDOW = Temporal.Duration.from({ minutes: 5 })

/**
 * The other half of `signEnvelope`, on the server another app calls: finds the caller whose
 * secret signed the envelope. The payload is returned as the string that was signed and is never
 * parsed here, so nothing of an unsigned call is read.
 *
 * @param body The request's body, already cut at the receiver's size limit.
 * @param callers Every configured caller; none refuses every envelope.
 * @param at The instant the call arrived.
 * @returns The caller and the signed payload, or a refusal.
 */
export function verifyEnvelope(
  body: string,
  callers: readonly EnvelopeCaller[],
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
  if (
    Math.abs(at.epochMilliseconds / 1000 - (timestamp as number)) > ENVELOPE_WINDOW.total('seconds')
  ) {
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
