import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * Finding out that an invoice never arrived.
 *
 * Two implementations behind one type:
 *
 * - **apps-script** — `SCRIPT__Mail__Bounces`, which reads the mailbox of the account it
 *   is deployed under. Reading another mailbox's failures means another deployment, not
 *   another parameter, so the endpoint this points at *is* the mailbox being swept.
 * - **local** — answers none. See below.
 *
 * ## Bounces are polled, not pushed
 *
 * Nothing tells the app an e-mail failed; the design's `Nedoručeno` comes from sweeping
 * the mailbox for delivery failures and matching them up. **Matching is this side's job**,
 * because only the app knows which address each document went to and when — the service
 * returns failures, not verdicts about invoices.
 *
 * ## Separate from sending, and why
 *
 * The two used to share one deployment. Splitting them is `SCRIPT__Mail__Bounces#4`: this
 * one holds `gmail.readonly` and nothing else, so a leaked `/exec` secret buys a read of
 * delivery failures and cannot send. Sending is `mail-send.server.ts`.
 *
 * That is also why there is **no idempotency key** here, where every write in this app
 * carries one: sweeping the mailbox twice returns what sweeping it once returned. The
 * freshness window on the signature is the whole replay story for a reader.
 */

export type Bounce = {
  at: string
  /**
   * Null when it could not be recovered from the bounce message.
   *
   * The bounce still comes through: showing that something failed beats silently showing
   * nothing. A row with no address is something a person can go and look at.
   */
  failedRecipient: string | null
  messageId: string
  /** Gmail's own one-line summary of the failure. */
  snippet: string
  subject: string
}

export type MailBounces = {
  bounces(sinceDays?: number): Promise<GasResult<{ bounces: Bounce[] }>>
}

export function createAppsScriptMailBounces(endpoint: SignedEndpoint): MailBounces {
  return {
    async bounces(sinceDays) {
      return postSigned<{ bounces: Bounce[] }>(endpoint, {
        // `op` has one value and still travels: it is the service's discriminator, and a
        // reader that later grows a second query should not have to change shape to gain
        // one.
        op: 'bounces',
        ...(sinceDays === undefined ? {} : { sinceDays }),
      })
    },
  }
}

/**
 * The development stand-in: always no bounces.
 *
 * Producing fake ones would mean inventing failures the app then reacts to, and a
 * `Nedoručeno` nobody can explain is worse than no data at all.
 */
export function createLocalMailBounces(): MailBounces {
  return {
    async bounces() {
      return { bounces: [], ok: true }
    },
  }
}
