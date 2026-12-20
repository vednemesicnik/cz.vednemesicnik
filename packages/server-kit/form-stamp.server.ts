import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  HONEYPOT_FIELD,
  STAMP_FIELD,
} from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

/**
 * The honeypot of a public form, which `FormStampFields` (`@vednemesicnik/ui`) draws: a field no
 * person fills, and the instant the form was drawn, signed so that a bot cannot backdate it.
 * Each app signs for a purpose of its own (`'zadosti-form-drawn:'`), so a stamp from one form never
 * passes another's.
 */

/** Sooner than this after the form was drawn, nobody filled it in, not even with autofill. */
export const FORM_MINIMUM_TIME = Temporal.Duration.from({ seconds: 1 })

/* Fifteen digits at most, so the instant is always one Temporal can hold. */
const STAMP = /^(\d{1,15})\.([\w-]{43})$/

/* The purpose is signed with the instant, so no other value signed with the same secrets passes. */
function signature(purpose: string, secret: string, milliseconds: string): Buffer {
  return createHmac('sha256', secret)
    .update(purpose + milliseconds)
    .digest()
}

/**
 * The stamp a drawn form carries: when it was drawn, and its signature.
 *
 * @param purpose The form's own prefix, the same the server checks with.
 * @param secrets `SESSION_SECRET`'s values, the newest first; the newest signs.
 * @returns `<epoch milliseconds>.<HMAC-SHA256, base64url>`.
 */
export function signFormStamp(
  purpose: string,
  secrets: readonly string[],
  instant: Temporal.Instant,
): string {
  let milliseconds = String(instant.epochMilliseconds)
  return `${milliseconds}.${signature(purpose, secrets[0] ?? '', milliseconds).toString('base64url')}`
}

/**
 * Whether a person could have sent the form: the honeypot is empty, the stamp is signed for
 * `purpose` by one of the secrets, and at least {@link FORM_MINIMUM_TIME} passed since it was
 * drawn.
 *
 * @param secrets `SESSION_SECRET`'s values; any of them verifies, so a rotation keeps open forms.
 * @param at When the form arrived.
 */
export function isPersonsSend(
  form: FormData,
  purpose: string,
  secrets: readonly string[],
  at: Temporal.Instant,
): boolean {
  let honeypot = form.get(HONEYPOT_FIELD)
  if (honeypot !== null && honeypot !== '') return false

  let stamp = form.get(STAMP_FIELD)
  let match = typeof stamp === 'string' ? STAMP.exec(stamp) : null
  if (match === null) return false
  let [, milliseconds = '', signed = ''] = match
  let given = Buffer.from(signed, 'base64url')
  let isSigned = secrets.some((secret) => {
    let expected = signature(purpose, secret, milliseconds)
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
  if (!isSigned) return false

  let drawn = Temporal.Instant.fromEpochMilliseconds(Number(milliseconds))
  return Temporal.Duration.compare(drawn.until(at), FORM_MINIMUM_TIME) >= 0
}
