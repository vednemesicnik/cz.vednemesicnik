import { envelopeSecret } from './envelope-secret.ts'
import type { Environment } from './environment.ts'
import {
  readSignedAddress,
  SIGNED_ADDRESS_STATUS,
  type SignedAddressRefusal,
} from './signed-address.server.ts'
import type { EnvelopeCaller } from './signed-envelope.server.ts'

/*
 * Portál's question of what waits for an address, `POST /api/v1/portal/waiting`, as every source
 * app answers it (`apps/portal/docs/architecture.md` § Sources). The call, the refusals, the log
 * and the reply are this file's; whom a card is shown and what it counts are the app's.
 */

/** The largest body read; anything bigger is refused unread. */
export const WAITING_BODY_LIMIT = 4096

/** One card under Portál's contract: counts, a time or a day, and a link, never a name. */
export type PortalCard = {
  count: number
  /** The nearest deadline, `YYYY-MM-DD`. */
  dueOn?: string
  /** Where the work is done, on the app's own origin. */
  href: string
  kind: string
  /** Since when the oldest thing waits, an ISO instant. */
  oldestAt?: string
  /** Of how many, on a progress card. */
  total?: number
}

/**
 * What an app answers for an address.
 *
 * @property outcome What the log says after the caller's name, never the address:
 *   `nothing, not-administrator`.
 */
export type PortalAnswer = { cards: readonly PortalCard[]; outcome: string }

const HEADERS = { 'Cache-Control': 'no-store' }

/**
 * Portál, the one app that may ask what waits for an address, by `SOURCE_SECRET_PORTAL`; none
 * while it is unset, which turns the path off. A secret shorter than 32 characters refuses the
 * deployment.
 */
export function portalCallers(environment: Environment): EnvelopeCaller[] {
  let secret = envelopeSecret(environment, 'SOURCE_SECRET_PORTAL')
  return secret === null ? [] : [{ name: 'portal', secret }]
}

function refuse(error: SignedAddressRefusal): Response {
  return Response.json({ error }, { headers: HEADERS, status: SIGNED_ADDRESS_STATUS[error] })
}

/**
 * Answers Portál's question: 404 without a caller, so the path does not exist until the secret
 * is set; a refusal for a body over `WAITING_BODY_LIMIT`, a wrong or old signature, or a payload
 * without an address; otherwise `{ "cards": [ … ] }` as `answer` decides. Every answer is
 * `no-store` and sets no cookie, and the log names the caller and the outcome, never the address.
 *
 * @param options.answer The app's own rule for the address, trimmed and lower-cased. An app that
 *   cannot tell right now answers an empty list, since anything but a 2xx pauses Portál's source
 *   for every address.
 */
export async function answerPortalWaiting(
  request: Request,
  options: {
    answer(email: string, caller: string): Promise<PortalAnswer>
    callers: readonly EnvelopeCaller[]
    now: () => Temporal.Instant
  },
): Promise<Response> {
  if (options.callers.length === 0) return new Response('Not Found', { status: 404 })
  let asked = await readSignedAddress(request, options.callers, options.now(), WAITING_BODY_LIMIT)
  if (!asked.ok) {
    console.log(
      asked.caller === null
        ? `[portal] refused: ${asked.error}`
        : `[portal] ${asked.caller}: refused, ${asked.error}`,
    )
    return refuse(asked.error)
  }
  let { cards, outcome } = await options.answer(asked.email, asked.caller)
  console.log(`[portal] ${asked.caller}: ${outcome}`)
  return Response.json({ cards }, { headers: HEADERS })
}
