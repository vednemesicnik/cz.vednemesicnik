import {
  type AuthorizationCheck,
  createAllowlistAuthorization,
  createAppsScriptAuthorization,
  parseAllowlist,
} from './is-authorized.server.ts'

/**
 * Reads the auth configuration out of the environment, and refuses to start when
 * production is configured in a way that would weaken the check.
 *
 * The rule this file enforces: **production never silently falls back.** A missing
 * variable throws at boot, where somebody will notice, rather than quietly
 * downgrading to a weaker policy that lets the wrong people in.
 */

const isProduction = process.env.NODE_ENV === 'production'

function required(name: string): string {
  let value = process.env[name]
  if (value === undefined || value === '') {
    throw new Error(`Chybí povinná proměnná prostředí ${name}.`)
  }
  return value
}

function optional(name: string, fallback = ''): string {
  return process.env[name] ?? fallback
}

/** Signs the session cookie. A fixed development value keeps local restarts painless. */
export function sessionSecrets(): string[] {
  if (isProduction) return required('SESSION_SECRET').split(',')
  return optional('SESSION_SECRET', 'development-only-session-secret').split(',')
}

export function appOrigin(): string {
  return optional('APP_ORIGIN', 'http://localhost:44600')
}

export type GoogleCredentials = { clientId: string; clientSecret: string }

/**
 * Google OAuth client credentials, or `null` when they are not configured.
 *
 * Null is allowed outside production so the app still runs without a Google Cloud
 * project — the sign-in page then says so instead of crashing on load.
 */
export function googleCredentials(): GoogleCredentials | null {
  if (isProduction) {
    return {
      clientId: required('GOOGLE_CLIENT_ID'),
      clientSecret: required('GOOGLE_CLIENT_SECRET'),
    }
  }

  let clientId = optional('GOOGLE_CLIENT_ID')
  let clientSecret = optional('GOOGLE_CLIENT_SECRET')
  if (clientId === '' || clientSecret === '') return null

  return { clientId, clientSecret }
}

/**
 * The Workspace domain accounts must belong to, or empty for none.
 *
 * No fallback, deliberately: an organisation's own domain baked into the source is a
 * default that quietly grants access to everybody on it the moment somebody forgets to
 * set the variable. Empty is the safe answer, because `createAllowlistAuthorization`
 * reads it as "no domain grants access" rather than "every domain does".
 */
export function authorizedDomain(): string {
  return optional('AUTHORIZED_DOMAIN')
}

/** Builds the authorization policy named by `AUTHORIZATION_MODE`. */
export function createAuthorization(): AuthorizationCheck {
  let mode = optional('AUTHORIZATION_MODE', isProduction ? '' : 'allowlist')

  if (mode === 'apps-script') {
    return createAppsScriptAuthorization({
      endpoint: required('GAS_GROUP_MEMBERSHIP_URL'),
      group: required('AUTHORIZED_GROUP'),
      secret: required('GAS_GROUP_MEMBERSHIP_SECRET'),
    })
  }

  if (mode === 'allowlist') {
    return createAllowlistAuthorization({
      allowedDomain: authorizedDomain(),
      editors: parseAllowlist(optional('AUTHORIZED_EDITORS')),
    })
  }

  throw new Error(`AUTHORIZATION_MODE musí být "allowlist" nebo "apps-script" (dostalo "${mode}").`)
}
