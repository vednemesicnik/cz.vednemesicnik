import { createMailBounces } from '../gas/environment.server.ts'
import type { MailBounces } from '../gas/mail-bounces.server.ts'

/**
 * The one mailbox reader the process sweeps with, built on first use.
 *
 * No context key and no middleware, unlike `Documents` and `Mail`: nothing in the request
 * path reads bounces. They are found by a background sweep and land on the invoice as a
 * tag, which is what the screens then read. If a page ever needs to trigger a sweep by
 * hand, this is what it would be handed.
 *
 * Memoised rather than module-level so that importing this file does not build a
 * primitive as a side effect — and called while the server starts, which keeps
 * `createMailBounces`'s promise that a misconfigured production process dies at boot.
 */
let shared: MailBounces | null = null

export function defaultMailBounces(): MailBounces {
  shared ??= createMailBounces()
  return shared
}
