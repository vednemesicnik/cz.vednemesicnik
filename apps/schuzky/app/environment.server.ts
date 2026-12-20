import { accountEmail, accountTokenKey } from '@vednemesicnik/server-kit/app-account/environment.ts'
import { envelopeSecret } from '@vednemesicnik/server-kit/envelope-secret.ts'
import {
  type Environment,
  isProduction,
  optionalVariable,
  requiredVariable,
} from '@vednemesicnik/server-kit/environment.ts'
import { mailSendEndpoint } from '@vednemesicnik/server-kit/mail/environment.ts'
import { portalCallers } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import { checkAddress, normalizeEmail } from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import {
  authorizedDomain,
  googleCredentials,
  groupMembershipEndpoint,
  initialAdminEmail as initialAdminEmailOf,
  appOrigin as originOr,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

import { databasePath } from './data/database.server.ts'

export {
  type Environment,
  isProduction,
  isUnreleased,
} from '@vednemesicnik/server-kit/environment.ts'
export { mailSendEndpoint } from '@vednemesicnik/server-kit/mail/environment.ts'
export { portalCallers } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
export {
  authorizedDomain,
  type GoogleCredentials,
  googleCredentials,
  type GroupMembershipEndpoint,
  groupMembershipEndpoint,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

/*
 * The app's configuration is the record `createSchuzky` was handed, never `process.env`
 * (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app,
 * `@vednemesicnik/server-kit/sign-in/environment.ts` the sign-in's variables). A variable is read
 * here, from that record.
 */

/** Where the app is reached; `http://localhost:44300` outside production without `APP_ORIGIN`. */
export function appOrigin(environment: Environment): string {
  return originOr(environment, 'http://localhost:44300')
}

/**
 * The first administrator, trimmed and lower-cased, read only while the app has none. A value
 * that is not an address on `AUTHORIZED_DOMAIN` refuses the deployment: that account could never
 * sign in to use the role. Without a domain nobody signs in, so there is nothing to check it by.
 */
export function initialAdminEmail(environment: Environment): string {
  let value = normalizeEmail(initialAdminEmailOf(environment))
  let domain = authorizedDomain(environment)
  if (value === '' || domain === '') return value
  if (!checkAddress(value, domain).ok) {
    throw new Error('INITIAL_ADMIN_EMAIL musí být adresa na doméně AUTHORIZED_DOMAIN.')
  }
  return value
}

/**
 * Where Žádosti is reached, for the link to ask for an account and for the status of a request;
 * `http://localhost:44200` outside production without `ZADOSTI_ORIGIN`. Anything but an address, or
 * one without `https` in production, refuses the deployment.
 */
export function zadostiOrigin(environment: Environment): string {
  let value = isProduction(environment)
    ? requiredVariable(environment, 'ZADOSTI_ORIGIN')
    : optionalVariable(environment, 'ZADOSTI_ORIGIN', 'http://localhost:44200')
  let url = URL.canParse(value) ? new URL(value) : null
  let isAllowed =
    url?.protocol === 'https:' || (!isProduction(environment) && url?.protocol === 'http:')
  if (url === null || !isAllowed)
    throw new Error('ZADOSTI_ORIGIN musí být adresa aplikace Žádosti.')
  return url.origin
}

/**
 * The secret the calls to Žádosti are signed with, the one Žádosti holds as `STATUS_SECRET_SCHUZKY`, or
 * `null` while there is none: the app then never asks, and the page keeps the nudge. A short one
 * refuses the deployment.
 */
export function zadostiStatusSecret(environment: Environment): string | null {
  return envelopeSecret(environment, 'ZADOSTI_STATUS_SECRET')
}

/** The key the app account's refresh token is encrypted with: base64 of 32 bytes. */
export function tokenKey(environment: Environment): Buffer {
  return accountTokenKey(environment, 'TOKEN_KEY')
}

/**
 * The only account the app calls Google's APIs as, lower-cased; `schuzky.app@` on the configured
 * domain outside production.
 */
export function appAccountEmail(environment: Environment): string {
  return accountEmail(environment, 'APP_ACCOUNT_EMAIL', 'schuzky.app')
}

/**
 * Every read that refuses a deployment, before anything is opened, so a host that started the
 * app keeps nothing of it. A variable production requires is read here as well as where it is
 * used.
 */
export function checkConfiguration(environment: Environment): void {
  databasePath(environment)
  appOrigin(environment)
  authorizedDomain(environment)
  googleCredentials(environment)
  sessionSecrets(environment)
  groupMembershipEndpoint(environment)
  initialAdminEmail(environment)
  mailSendEndpoint(environment)
  tokenKey(environment)
  appAccountEmail(environment)
  zadostiOrigin(environment)
  zadostiStatusSecret(environment)
  portalCallers(environment)
}
