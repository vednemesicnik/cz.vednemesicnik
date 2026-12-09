import type { Environment } from '@vednemesicnik/server-kit/environment.ts'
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
}
