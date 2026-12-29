import {
  type Environment,
  isProduction,
  optionalVariable,
  requiredVariable,
} from '@vednemesicnik/server-kit/environment.ts'
import {
  appOrigin as originOr,
  authorizedDomain,
  googleCredentials,
  groupMembershipEndpoint,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

import { databasePath } from './data/database.server.ts'
import type { SignedEndpoint } from './gas/signed-request.server.ts'

export {
  type Environment,
  isProduction,
  isUnreleased,
} from '@vednemesicnik/server-kit/environment.ts'
export {
  authorizedDomain,
  type GoogleCredentials,
  googleCredentials,
  groupMembershipEndpoint,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

/*
 * The app's configuration is the record `createFakturace` was handed, never `process.env`
 * (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app,
 * `@vednemesicnik/server-kit/sign-in/environment.ts` the sign-in's variables). A variable is read
 * here, from that record.
 */

/** Where the app is reached; `http://localhost:44600` outside production without `APP_ORIGIN`. */
export function appOrigin(environment: Environment): string {
  return originOr(environment, 'http://localhost:44600')
}

/**
 * The one Google group whose members the app lets in. Empty only outside production, and then
 * nobody gets in.
 */
export function authorizedGroup(environment: Environment): string {
  let name = 'AUTHORIZED_GROUP'
  let group = isProduction(environment)
    ? requiredVariable(environment, name)
    : optionalVariable(environment, name)
  return group.trim().toLowerCase()
}

/** The Apps Script services that take a signed call, by the names their variables carry. */
export type GasService =
  | 'ACCOUNTING_EXPORT'
  | 'DATABASE_BACKUP'
  | 'INVOICE_PDF'
  | 'MAIL_BOUNCES'
  | 'MAIL_SEND'

const GAS_SERVICES: readonly GasService[] = [
  'ACCOUNTING_EXPORT',
  'DATABASE_BACKUP',
  'INVOICE_PDF',
  'MAIL_BOUNCES',
  'MAIL_SEND',
]

/**
 * Where a service answers and the secret its calls are signed with, `GAS_<service>_URL` and
 * `GAS_<service>_SECRET`, or `null` outside production when either is missing.
 */
export function gasEndpoint(environment: Environment, service: GasService): SignedEndpoint | null {
  let secretName = `GAS_${service}_SECRET`
  let urlName = `GAS_${service}_URL`
  if (isProduction(environment)) {
    return {
      secret: requiredVariable(environment, secretName),
      url: requiredVariable(environment, urlName),
    }
  }

  let secret = optionalVariable(environment, secretName)
  let url = optionalVariable(environment, urlName)
  return secret === '' || url === '' ? null : { secret, url }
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
  authorizedGroup(environment)
  googleCredentials(environment)
  sessionSecrets(environment)
  groupMembershipEndpoint(environment)
  for (let service of GAS_SERVICES) gasEndpoint(environment, service)
}
