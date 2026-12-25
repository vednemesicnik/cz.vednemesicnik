import {
  createFakeConsent,
  type FakeConsent,
} from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'

import { APP_ACCOUNT_SCOPES } from './domain/app-account.ts'
import { routes } from './routes.ts'

/** Google's consent for the suite and the fake app, asked for what Žádosti asks for. */
export function createFakeAccountConsent(expectedEmail: string): FakeConsent {
  return createFakeConsent({
    callbackPath: routes.admin.settings.account.callback.href(),
    expectedEmail,
    refusedScope: APP_ACCOUNT_SCOPES[0],
    scopes: APP_ACCOUNT_SCOPES,
  })
}
