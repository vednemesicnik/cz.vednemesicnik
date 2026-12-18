import { readCappedText } from '@vednemesicnik/server-kit/capped-body.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import type { SourceEndpoint } from '../environment.server.ts'
import { ANSWER_BYTE_LIMIT, readAnswer, type SourceCard } from './answer.ts'

/*
 * Asking one source what waits for an address (`architecture.md` § Sources): `POST
 * <source>/api/v1/portal/waiting` with `{ "email": … }` in the estate's signed envelope.
 */

/** The contract's path under a source's address. */
export const WAITING_PATH = '/api/v1/portal/waiting'

/**
 * How long a request may take before it counts as no answer. The page waits far less; this bounds
 * the request that goes on after the page was drawn, so an Apps Script source that takes seconds
 * can still answer for the next view.
 */
export const ASK_TIMEOUT_MS = 10_000

/* One report of a kind per source in this long, so a source that keeps answering wrong is told
   once a minute rather than on every page. */
const REPORT_EVERY = Temporal.Duration.from({ minutes: 1 })

export type SourceOutcome =
  | { kind: 'answer'; cards: SourceCard[] }
  /**
   * `isTransport`: the source did not answer, answered with an error or refused the call, which
   * pauses it for everybody. Otherwise its answer for this address was outside the contract.
   */
  | { kind: 'failed'; isTransport: boolean }

/** Asks about the signed-in person's own address, never another. Never throws. */
export type AskSource = (email: string) => Promise<SourceOutcome>

/**
 * The client of one source. The address travels in the signed body alone: no log line, report or
 * URL carries it, which is why a failure is named by its kind and never by the error it came with.
 * A refusal (a redirect included) or an answer outside the contract is reported as well as logged,
 * since it does not fix itself; a timeout or a server error is only logged.
 */
export function createAskSource({
  endpoint,
  fetch: send = fetch,
  now,
  reportError = ignoreErrors,
  timeoutMs = ASK_TIMEOUT_MS,
}: {
  endpoint: SourceEndpoint
  fetch?: typeof fetch
  now: () => Temporal.Instant
  reportError?: ReportError
  timeoutMs?: number
}): AskSource {
  let { source } = endpoint
  let reported = new Map<string, Temporal.Instant>()

  function report(what: string): void {
    let at = now()
    let last = reported.get(what)
    if (last !== undefined && Temporal.Instant.compare(at, last.add(REPORT_EVERY)) < 0) return
    reported.set(what, at)
    reportError(new Error(what), 'sources')
  }

  function failed(
    what: string,
    { isTransport, isOurs }: { isOurs: boolean; isTransport: boolean },
  ) {
    console.error(`[sources] ${what}`)
    if (isOurs) report(what)
    return { isTransport, kind: 'failed' } as const
  }

  return async (email) => {
    let timestamp = Math.floor(now().epochMilliseconds / 1000)
    let response: Response
    let text: string | null
    try {
      response = await send(`${endpoint.url}${WAITING_PATH}`, {
        body: JSON.stringify(signEnvelope(endpoint.secret, JSON.stringify({ email }), timestamp)),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      })
      text = response.ok ? await readCappedText(response, ANSWER_BYTE_LIMIT) : null
    } catch {
      return failed(`${source.name} did not answer`, { isOurs: false, isTransport: true })
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      let isRefusal = response.status < 500
      return failed(`${source.name} answered with HTTP ${response.status}`, {
        isOurs: isRefusal,
        isTransport: true,
      })
    }
    if (text === null) {
      return failed(`${source.name} answered more than ${ANSWER_BYTE_LIMIT} bytes`, {
        isOurs: true,
        isTransport: false,
      })
    }

    let answer = readAnswer(text, source, endpoint.origin)
    if (!answer.ok) {
      return failed(`${source.name} answered outside the contract: ${answer.reason}`, {
        isOurs: true,
        isTransport: false,
      })
    }
    for (let field of new Set(answer.dropped)) {
      console.error(`[sources] ${source.name}: a card was left out for its ${field}`)
      report(`${source.name}: a card was left out for its ${field}`)
    }
    return { cards: answer.cards, kind: 'answer' }
  }
}
