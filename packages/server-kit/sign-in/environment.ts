import {
  type Environment,
  isProduction,
  optionalVariable as optional,
  requiredVariable as required,
} from '../environment.ts'
import { checkAddress, normalizeEmail } from './access-address.ts'

/*
 * The variables of a Google sign-in, as every Remix app reads them.
 *
 * Production never falls back: a missing variable throws at startup, where somebody will notice,
 * rather than quietly weakening who may sign in. Outside production an app still starts without
 * Google, so it can be worked on with no `.env`; then nobody can sign in, which is the safe way
 * for it to be incomplete.
 */

/** Signs the session cookie. Several, comma-separated, during a rotation: the newest first. */
export function sessionSecrets(environment: Environment): string[] {
  if (isProduction(environment)) return required(environment, 'SESSION_SECRET').split(',')
  return optional(environment, 'SESSION_SECRET', 'development-only-session-secret').split(',')
}

/**
 * Where the app is reached, for the address Google sends the browser back to.
 *
 * @param developmentOrigin The app's own local address, used outside production when
 *   `APP_ORIGIN` is not set.
 */
export function appOrigin(environment: Environment, developmentOrigin: string): string {
  if (isProduction(environment)) return required(environment, 'APP_ORIGIN')
  return optional(environment, 'APP_ORIGIN', developmentOrigin)
}

export type GoogleCredentials = { clientId: string; clientSecret: string }

/** The Google OAuth client, or `null` outside production when it is not configured. */
export function googleCredentials(environment: Environment): GoogleCredentials | null {
  if (isProduction(environment)) {
    return {
      clientId: required(environment, 'GOOGLE_CLIENT_ID'),
      clientSecret: required(environment, 'GOOGLE_CLIENT_SECRET'),
    }
  }

  let clientId = optional(environment, 'GOOGLE_CLIENT_ID')
  let clientSecret = optional(environment, 'GOOGLE_CLIENT_SECRET')
  return clientId === '' || clientSecret === '' ? null : { clientId, clientSecret }
}

/**
 * The Workspace domain every account must be on, without the `@`.
 *
 * No default: a domain written into the source would let everybody on it in the moment somebody
 * forgot the variable. Empty means nobody, and production refuses to start with it empty.
 */
export function authorizedDomain(environment: Environment): string {
  if (isProduction(environment)) return required(environment, 'AUTHORIZED_DOMAIN').toLowerCase()
  return optional(environment, 'AUTHORIZED_DOMAIN').toLowerCase()
}

/** The first administrator, read only while the app's list of administrators is empty. */
export function initialAdminEmail(environment: Environment): string {
  return optional(environment, 'INITIAL_ADMIN_EMAIL')
}

/**
 * `initialAdminEmail()`, trimmed and lower-cased, for an app that signs in by the domain alone. A
 * value that is not an address on `AUTHORIZED_DOMAIN` refuses the deployment: that account could
 * never sign in to use the role. Without a domain nobody signs in, so there is nothing to check it
 * by.
 */
export function initialDomainAdminEmail(environment: Environment): string {
  let value = normalizeEmail(initialAdminEmail(environment))
  let domain = authorizedDomain(environment)
  if (value === '' || domain === '') return value
  if (!checkAddress(value, domain).ok) {
    throw new Error('INITIAL_ADMIN_EMAIL musí být adresa na doméně AUTHORIZED_DOMAIN.')
  }
  return value
}

export type GroupMembershipEndpoint = { secret: string; url: string }

/**
 * `SCRIPT__Auth__Group_Membership` (`GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET`),
 * or `null` outside production when it is not configured.
 */
export function groupMembershipEndpoint(environment: Environment): GroupMembershipEndpoint | null {
  if (isProduction(environment)) {
    return {
      secret: required(environment, 'GAS_GROUP_MEMBERSHIP_SECRET'),
      url: required(environment, 'GAS_GROUP_MEMBERSHIP_URL'),
    }
  }

  let url = optional(environment, 'GAS_GROUP_MEMBERSHIP_URL')
  let secret = optional(environment, 'GAS_GROUP_MEMBERSHIP_SECRET')
  return url === '' || secret === '' ? null : { secret, url }
}
