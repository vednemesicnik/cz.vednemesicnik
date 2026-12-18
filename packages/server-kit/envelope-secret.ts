import { type Environment, optionalVariable } from './environment.ts'

/* An HMAC key shorter than this is a password someone typed, not a secret. */
export const ENVELOPE_SECRET_MIN_LENGTH = 32

/**
 * A secret that signs envelopes between two apps (`signed-envelope.server.ts`), read from the
 * variable `name`. Unset or empty turns the call it guards off.
 *
 * @returns The secret, or `null` when the variable is unset or empty.
 * @throws When the secret is shorter than `ENVELOPE_SECRET_MIN_LENGTH`, which refuses the
 *   deployment.
 */
export function envelopeSecret(environment: Environment, name: string): string | null {
  let secret = optionalVariable(environment, name)
  if (secret === '') return null
  if (secret.length < ENVELOPE_SECRET_MIN_LENGTH) {
    throw new Error(`${name} musí mít aspoň ${ENVELOPE_SECRET_MIN_LENGTH} znaků.`)
  }
  return secret
}
