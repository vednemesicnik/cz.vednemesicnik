import {
  type Environment,
  isProduction,
  optionalVariable,
} from '@vednemesicnik/server-kit/environment.ts'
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
import { CATALOGUE, type Catalogue, type Source } from './sources/catalogue.ts'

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
 * The app's configuration is the record `createPortal` was handed, never `process.env`
 * (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app,
 * `@vednemesicnik/server-kit/sign-in/environment.ts` the sign-in's variables). A variable is read
 * here, from that record.
 */

/** Where the app is reached; `http://localhost:44400` outside production without `APP_ORIGIN`. */
export function appOrigin(environment: Environment): string {
  return originOr(environment, 'http://localhost:44400')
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

/** A source turned on: where it is asked and the secret its requests are signed with. */
export type SourceEndpoint = {
  /** The only origin its cards may link to. */
  origin: string
  secret: string
  source: Source
  /** Its address without a trailing slash; the contract's path is added to it. */
  url: string
}

/* As long as the secrets of Účty's status API (`STATUS_SECRET_<CALLER>`). */
const SOURCE_SECRET_MIN_LENGTH = 32

/**
 * The sources of the catalogue that are turned on (`architecture.md` § Sources): each by
 * `SOURCE_URL_<NAME>` and `SOURCE_SECRET_<NAME>`, the name in upper case. A source without a
 * secret is off. A secret without an address, a short secret, an address that is not one, or one
 * that is not `https:` in production refuses the deployment.
 */
export function sourceEndpoints(environment: Environment, catalogue: Catalogue): SourceEndpoint[] {
  return catalogue.flatMap((source) => {
    let suffix = source.name.toUpperCase()
    let secret = optionalVariable(environment, `SOURCE_SECRET_${suffix}`)
    if (secret === '') return []
    let address = optionalVariable(environment, `SOURCE_URL_${suffix}`)
    if (address === '') {
      throw new Error(`Chybí SOURCE_URL_${suffix} ke zdroji se SOURCE_SECRET_${suffix}.`)
    }
    if (secret.length < SOURCE_SECRET_MIN_LENGTH) {
      throw new Error(`SOURCE_SECRET_${suffix} musí mít aspoň ${SOURCE_SECRET_MIN_LENGTH} znaků.`)
    }
    let url: URL
    try {
      url = new URL(address)
    } catch {
      throw new Error(`SOURCE_URL_${suffix} není adresa.`)
    }
    let isSecure = url.protocol === 'https:'
    if ((!isSecure && url.protocol !== 'http:') || (!isSecure && isProduction(environment))) {
      throw new Error(`SOURCE_URL_${suffix} musí začínat https://.`)
    }
    return [{ origin: url.origin, secret, source, url: address.replace(/\/+$/, '') }]
  })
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
  sourceEndpoints(environment, CATALOGUE)
}
