import type { Database } from 'remix/data-table'

import type { Environment } from '../environment.ts'
import type { ReportError } from '../report.ts'
import { authorizedDomain, googleCredentials } from '../sign-in/environment.ts'
import { type AccountToken, createAccountToken } from './access-token.server.ts'
import { type AccountStore, createAccountStore } from './account-store.server.ts'
import type { AppAccount } from './connect-steps.server.ts'
import { type AccountConsent, createGoogleConsent } from './consent.server.ts'
import type { FakeConsent } from './fake-consent.server.ts'

/** What the account is called in the app's log lines and error reports. */
export const ACCOUNT_AREA = 'account'

/** How long Google may take to hand out an access token; a page waits for it. */
const TOKEN_TIMEOUT_MS = 10_000

/** What an app takes of the suite's fake consent. */
export type ConsentAnswers = Pick<FakeConsent, 'consent' | 'credentials' | 'fetch'>

/**
 * The fake consent whose account also reaches the fakes of Google's APIs.
 *
 * @param apis The fake that answers each host, as `sheets.googleapis.com`; the token endpoint stays
 *   the consent's.
 */
export function withFakeApis(
  { consent, credentials, fetch }: ConsentAnswers,
  apis: Readonly<Record<string, typeof globalThis.fetch>>,
): ConsentAnswers {
  return {
    consent,
    credentials,
    fetch: async (input, init) => (apis[new URL(String(input)).hostname] ?? fetch)(input, init),
  }
}

/** The account an app works as: who it is, the way to connect it and its access token. */
export type ConnectedAccount = {
  account: AppAccount
  consent: AccountConsent
  token: AccountToken
}

export type ConnectedAccountOptions = {
  /** Where Google sends the browser back, a path of the app. */
  callbackPath: string
  /** The field a connection is recorded under in `settings_changes`, in an app that has the table. */
  changeField?: string
  /** The only account a connection accepts (`accountEmail()`). */
  expectedEmail: string
  fakeConsent?: ConsentAnswers
  /** Encrypts the refresh token (`accountTokenKey()`). */
  key: Buffer
  now: () => Temporal.Instant
  /** Where the app is reached. */
  origin: string
  reportError: ReportError
  scopes: readonly string[]
}

/** The account with its encrypted token: the row of the app's table `app_account`. */
export function createAppAccountStore(
  database: Database,
  options: { changeField?: string; key: Buffer; reportError?: ReportError },
): AccountStore {
  return createAccountStore(database, { ...options, area: ACCOUNT_AREA, table: 'app_account' })
}

/** An app's account on the deployment's own OAuth client, or on the suite's fake consent. */
export function createConnectedAccount(
  database: Database,
  environment: Environment,
  {
    callbackPath,
    changeField,
    expectedEmail,
    fakeConsent,
    key,
    now,
    origin,
    reportError,
    scopes,
  }: ConnectedAccountOptions,
): ConnectedAccount {
  let store = createAppAccountStore(database, { changeField, key, reportError })
  let credentials = fakeConsent?.credentials ?? googleCredentials(environment)
  return {
    account: { expectedEmail, store },
    consent:
      fakeConsent?.consent ??
      createGoogleConsent({
        callbackPath,
        credentials,
        domain: authorizedDomain(environment),
        expectedEmail,
        origin,
        scopes,
      }),
    token: createAccountToken({
      area: ACCOUNT_AREA,
      credentials,
      fetch: fakeConsent?.fetch,
      now,
      store,
      timeoutMs: TOKEN_TIMEOUT_MS,
    }),
  }
}
