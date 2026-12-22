import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { callSigned } from '@vednemesicnik/server-kit/signed-call.server.ts'

/*
 * Whether a request for an account waits in Žádosti (`architecture.md` § Žádosti, the account app): its
 * `POST /api/v1/requests/status`, asked while a guest's page is drawn (`13d`).
 */

/** What Žádosti says of one address. Done, declined, unverified and never asked are all `none`. */
export type RequestStatus =
  | { kind: 'none' }
  /** The Prague day the request started to wait. */
  | { kind: 'pending'; since: Temporal.PlainDate }
  | { kind: 'unavailable' }

/** Asks about one address the app knows to be its reader's. Never throws. */
export type AskRequestStatus = (email: string) => Promise<RequestStatus>

/** How long a page waits for Žádosti before it is drawn without the answer. */
export const STATUS_TIMEOUT_MS = 500

/* The longest answer read; the contract's own is under a hundred bytes. */
const ANSWER_BYTE_LIMIT = 4096

/** How long nobody asks after a failure, so a dead Žádosti does not slow every page. */
export const STATUS_PAUSE = Temporal.Duration.from({ seconds: 60 })

/** The app without a shared secret: it never asks and never knows. */
export const requestStatusUnavailable: AskRequestStatus = async () => ({ kind: 'unavailable' })

/** The answer as Žádosti's contract writes it, or `null` for anything else. */
function readAnswer(body: unknown): RequestStatus | null {
  if (typeof body !== 'object' || body === null) return null
  let { ok, pending, since } = body as Record<string, unknown>
  if (ok !== true) return null
  if (pending === false) return { kind: 'none' }
  if (pending !== true || typeof since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    return null
  }
  try {
    return { kind: 'pending', since: Temporal.PlainDate.from(since) }
  } catch {
    return null
  }
}

/**
 * Asks Žádosti by a call signed with the shared secret. The address travels in the signed body alone:
 * no log line, report or URL carries it, which is why a failure is named by its kind and never by
 * the error it came with.
 *
 * A failure of any kind is `unavailable`, and for `STATUS_PAUSE` after it nobody asks. One that
 * does not fix itself, a refusal or an answer outside the contract, is reported as well, once a
 * pause; a timeout or a server error is only logged.
 */
export function createRequestStatus({
  fetch: send = fetch,
  now,
  origin,
  reportError = ignoreErrors,
  secret,
  timeoutMs = STATUS_TIMEOUT_MS,
}: {
  fetch?: typeof fetch
  now: () => Temporal.Instant
  /** Where Žádosti is reached. */
  origin: string
  reportError?: ReportError
  secret: string
  timeoutMs?: number
}): AskRequestStatus {
  let pausedUntil: Temporal.Instant | null = null

  function isPaused(): boolean {
    return pausedUntil !== null && Temporal.Instant.compare(now(), pausedUntil) < 0
  }

  function failed(what: string, isOurs: boolean): RequestStatus {
    /* Pages drawn at once may all have asked before the first failure: one line for them all. */
    if (isPaused()) return { kind: 'unavailable' }
    pausedUntil = now().add(STATUS_PAUSE)
    console.error(`[accounts] ${what}`)
    if (isOurs) reportError(new Error(what), 'accounts')
    return { kind: 'unavailable' }
  }

  return async (email) => {
    if (isPaused()) return { kind: 'unavailable' }

    let outcome = await callSigned({
      answerByteLimit: ANSWER_BYTE_LIMIT,
      at: now(),
      fetch: send,
      payload: { email },
      secret,
      timeoutMs,
      url: `${origin}/api/v1/requests/status`,
    })
    if (outcome.kind === 'unanswered') {
      return failed('Žádosti did not answer the request status', false)
    }
    if (outcome.kind === 'refused') {
      return failed(
        `Žádosti answered the request status with HTTP ${outcome.status}`,
        outcome.status < 500,
      )
    }

    let body: unknown = null
    try {
      if (outcome.kind === 'answered') body = JSON.parse(outcome.text)
    } catch {
      /* Not JSON is outside the contract, as too long an answer or any other body `readAnswer`
         does not know. */
    }
    return (
      readAnswer(body) ?? failed('Žádosti answered the request status outside its contract', true)
    )
  }
}
