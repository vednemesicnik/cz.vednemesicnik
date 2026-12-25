import {
  type AccountToken,
  createAccountToken,
} from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import {
  type AccountConsent,
  createGoogleConsent,
} from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import type { FakeConsent } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import { ACCOUNT_AREA, createAppAccountStore } from '../data/app-account.server.ts'
import { APP_ACCOUNT_SCOPES } from '../domain/app-account.ts'
import { now } from '../domain/time.ts'
import {
  appAccountEmail,
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
  tokenKey,
} from '../environment.server.ts'
import { routes } from '../routes.ts'

/** How long Google may take to hand out an access token; a page waits for it. */
const TOKEN_TIMEOUT_MS = 10_000

/** What the app takes of the suite's fake consent. */
export type ConsentAnswers = Pick<FakeConsent, 'consent' | 'credentials' | 'fetch'>

/** The account an admission is filed as: who it is, the way to connect it and its access token. */
export type ConnectedAccount = {
  account: AppAccount
  consent: AccountConsent
  token: AccountToken
}

/** The app's account on the deployment's own OAuth client, or on the suite's fake consent. */
export function createConnectedAccount(
  database: Database,
  environment: Environment,
  { fakeConsent, reportError }: { fakeConsent?: ConsentAnswers; reportError: ReportError },
): ConnectedAccount {
  let expectedEmail = appAccountEmail(environment)
  let store = createAppAccountStore(database, { key: tokenKey(environment), reportError })
  let credentials = fakeConsent?.credentials ?? googleCredentials(environment)
  return {
    account: { expectedEmail, store },
    consent:
      fakeConsent?.consent ??
      createGoogleConsent({
        callbackPath: routes.admin.settings.account.callback.href(),
        credentials,
        domain: authorizedDomain(environment),
        expectedEmail,
        origin: appOrigin(environment),
        scopes: APP_ACCOUNT_SCOPES,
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
