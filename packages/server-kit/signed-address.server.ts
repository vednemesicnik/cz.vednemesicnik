import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'

import { readCappedText } from './capped-body.server.ts'
import { normalizeEmail } from './sign-in/access-address.ts'
import { type EnvelopeCaller, verifyEnvelope } from './signed-envelope.server.ts'

/** Why a signed question about an address is refused, as its answer's `error` says it. */
export type SignedAddressRefusal = 'invalid_payload' | 'invalid_signature' | 'too_large'

/** The status each refusal is answered with. */
export const SIGNED_ADDRESS_STATUS: Record<SignedAddressRefusal, number> = {
  invalid_payload: 400,
  invalid_signature: 401,
  too_large: 413,
}

export type SignedAddress =
  | { ok: true; caller: string; email: string }
  /* `caller` is known once the signature holds, so a refused payload can be logged by it. */
  | { ok: false; caller: string | null; error: SignedAddressRefusal }

/** The asked address, or `null` when the signed payload is not `{ "email": "…" }`. */
function askedAddress(payload: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch {
    return null
  }
  let email = (parsed as Record<string, unknown> | null)?.['email']
  if (typeof email !== 'string') return null
  let address = normalizeEmail(email)
  return isEmailShaped(address) ? address : null
}

/**
 * Reads another app's server asking about an address: the body cut at `limit` before a byte past
 * it is read, the envelope verified against `callers`, then the signed `{ "email": "…" }`,
 * trimmed and lower-cased. What the app answers about the address stays the app's.
 *
 * @param at The instant the call arrived.
 */
export async function readSignedAddress(
  request: Request,
  callers: readonly EnvelopeCaller[],
  at: Temporal.Instant,
  limit: number,
): Promise<SignedAddress> {
  let body = await readCappedText(request, limit)
  if (body === null) return { caller: null, error: 'too_large', ok: false }
  let envelope = verifyEnvelope(body, callers, at)
  if (!envelope.ok) return { caller: null, error: 'invalid_signature', ok: false }
  let email = askedAddress(envelope.payload)
  if (email === null) return { caller: envelope.caller, error: 'invalid_payload', ok: false }
  return { caller: envelope.caller, email, ok: true }
}
