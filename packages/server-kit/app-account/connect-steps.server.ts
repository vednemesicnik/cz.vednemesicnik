import type { RequestContext } from 'remix/router'
import { Session } from 'remix/session'

import { flashToast } from '../page-toast.server.ts'
import { failedFinishLine } from '../sign-in/google.server.ts'
import type { AccountStore } from './account-store.server.ts'
import { connectAccount } from './connect.server.ts'
import { flashConnectionRefusal } from './connection-refusal.server.ts'
import type { AccountConsent } from './consent.server.ts'

/*
 * What an app's two actions do on the way to Google's consent and back. The routes, who may
 * take them and where they lead stay in each app.
 */

/** The account an app calls Google's APIs as. */
export type AppAccount = {
  /** `publikace.app@…`, lower-cased: the only account a connection accepts. */
  expectedEmail: string
  store: AccountStore
}

/* Any action's context: only the session and the address are read, as Remix types it. */
type AnyContext = RequestContext<any, any>

/* The app's `session()` middleware stands above every route that connects the account. */
function sessionOf(context: AnyContext): Session {
  return context.get(Session) as Session
}

/**
 * Sends the browser to Google, or answers `null` where no OAuth client is configured and leaves
 * the refusal in the session for the card.
 */
export async function startConnection(
  context: AnyContext,
  consent: AccountConsent,
): Promise<Response | null> {
  let toGoogle = consent.start(context)
  if (toGoogle !== null) return toGoogle
  flashConnectionRefusal(sessionOf(context), { reason: 'failed' })
  return null
}

export type FinishOptions = {
  account: AppAccount
  /** The prefix of the log lines. */
  area: string
  at: Temporal.Instant
  /** The address of the person who connects it. */
  by: string
  /** The toast once it is connected. */
  connectedToast: string
  consent: AccountConsent
  /** Every scope the app cannot work without. */
  scopes: readonly string[]
}

/**
 * The return from Google's consent. Only the one expected account with every permission is
 * stored; a refusal writes nothing, so the account stays as it was, connected or not. How it went
 * is left in the session and never in the address, because it can name the refused account.
 *
 * This is not a sign-in: the person's own session goes on as it is.
 */
export async function finishConnection(
  context: AnyContext,
  { account, area, at, by, connectedToast, consent, scopes }: FinishOptions,
): Promise<void> {
  let session = sessionOf(context)
  let logUnfinished = (reason: string) =>
    console.error(`[${area}] connecting the account did not finish: ${reason}`)

  let answer = await consent.finish(context)
  if (!answer.ok) {
    logUnfinished(failedFinishLine(answer.error))
    /* A cancelled consent grants nothing, so it reads as a permission that is missing. */
    flashConnectionRefusal(session, { reason: answer.isCancelled ? 'missing-scope' : 'failed' })
    return
  }

  let { returned } = answer
  let { expectedEmail, store } = account
  let decision = await connectAccount(store, returned, { at, by, expectedEmail, scopes })
  if (decision.ok) {
    flashToast(context, { message: connectedToast, tone: 'neutral' })
    return
  }

  if (decision.reason === 'missing-scope') {
    /* The page has one sentence for all of them; which one it was is only here. */
    let missing = scopes.filter((scope) => !returned.scopes.includes(scope))
    logUnfinished(`Google did not grant ${missing.join(', ')}`)
  }
  if (decision.reason === 'failed') {
    logUnfinished('Google sent no refresh token, or an address it does not vouch for')
  }
  let { ok: _ok, ...refusal } = decision
  flashConnectionRefusal(session, refusal)
}
