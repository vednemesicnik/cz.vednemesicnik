import { readCappedText } from './capped-body.server.ts'
import { signEnvelope } from './signed-envelope.server.ts'

/*
 * One app's server calling another's in the estate's signed envelope. What the payload holds
 * travels in the signed body alone: neither the URL nor the outcome carries it, so an app can log
 * the outcome as it is.
 */

export type SignedCallOutcome =
  /** A 2xx, whose whole body is `text`. */
  | { kind: 'answered'; text: string }
  /** Any other status, a redirect included, which is never followed. */
  | { kind: 'refused'; status: number }
  /** A 2xx whose body is longer than the app reads. */
  | { kind: 'too_long' }
  /**
   * No whole answer in time. The call may still have reached the other app and been acted on.
   */
  | { kind: 'unanswered' }

/**
 * Posts `payload`, signed with the secret both apps share, and reads the answer. Never throws and
 * never repeats: pausing, reporting and reading what the answer says are the calling app's.
 *
 * @param options.answerByteLimit The longest body read of an answer.
 * @param options.timeoutMs How long the whole call may take, its body included.
 */
export async function callSigned(options: {
  answerByteLimit: number
  at: Temporal.Instant
  fetch?: typeof fetch
  payload: unknown
  secret: string
  timeoutMs: number
  url: string
}): Promise<SignedCallOutcome> {
  let { answerByteLimit, at, fetch: send = fetch, payload, secret, timeoutMs, url } = options
  let timestamp = Math.floor(at.epochMilliseconds / 1000)
  try {
    let response = await send(url, {
      body: JSON.stringify(signEnvelope(secret, JSON.stringify(payload), timestamp)),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return { kind: 'refused', status: response.status }
    }
    let text = await readCappedText(response, answerByteLimit)
    return text === null ? { kind: 'too_long' } : { kind: 'answered', text }
  } catch {
    return { kind: 'unanswered' }
  }
}
