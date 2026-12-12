import { createHmac } from 'node:crypto'

/** The key the limits' HMAC is made under, derived from the session secret. */
export function limitSecretOf(formSecrets: readonly string[]): Buffer {
  return createHmac('sha256', formSecrets[0] ?? '')
    .update('schuzky:limit-keys')
    .digest()
}

/**
 * What a limit key is made of never reaches the database: an address or an IP, as an HMAC under
 * a key of its own derived from the session secret, so that a copy of the database cannot be
 * tried against every IP.
 */
export function limitKey(secret: Buffer, value: string): string {
  return createHmac('sha256', secret).update(value).digest('hex')
}
