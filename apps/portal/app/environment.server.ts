import { appAddress } from '@vednemesicnik/server-kit/app-address.ts'
import type { Environment } from '@vednemesicnik/server-kit/environment.ts'
import { envelopeSecret } from '@vednemesicnik/server-kit/envelope-secret.ts'
import {
  authorizedDomain,
  googleCredentials,
  groupMembershipEndpoint,
  initialDomainAdminEmail,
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
  initialDomainAdminEmail,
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

/** A source turned on: where it is asked and the secret its requests are signed with. */
export type SourceEndpoint = {
  /** The only origin its cards may link to. */
  origin: string
  secret: string
  source: Source
  /** Its address without a trailing slash; the contract's path is added to it. */
  url: string
}

/**
 * The sources of the catalogue that are turned on (`architecture.md` § Sources): each by
 * `SOURCE_URL_<NAME>` and `SOURCE_SECRET_<NAME>`, the name in upper case. A source without a
 * secret is off. A secret without an address, a short secret, an address that is not one, or one
 * that is not `https:` in production refuses the deployment.
 */
export function sourceEndpoints(environment: Environment, catalogue: Catalogue): SourceEndpoint[] {
  return catalogue.flatMap((source) => {
    let suffix = source.name.toUpperCase()
    let secret = envelopeSecret(environment, `SOURCE_SECRET_${suffix}`)
    if (secret === null) return []
    let address = appAddress(environment, `SOURCE_URL_${suffix}`)
    if (address === null) {
      throw new Error(`Chybí SOURCE_URL_${suffix} ke zdroji se SOURCE_SECRET_${suffix}.`)
    }
    return [{ ...address, secret, source }]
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
  initialDomainAdminEmail(environment)
  sourceEndpoints(environment, CATALOGUE)
}
