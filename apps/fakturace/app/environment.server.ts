import { accountEmail, accountTokenKey } from '@vednemesicnik/server-kit/app-account/environment.ts'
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
  initialDomainAdminEmail,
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

/** The Apps Script services that take a signed call, by the names their variables carry. */
export type GasService = 'INVOICE_PDF' | 'MAIL_BOUNCES' | 'MAIL_SEND'

/**
 * The services production does not start without. The mailbox of returned e-mails is not among them:
 * without it only its job fails.
 */
const REQUIRED_GAS_SERVICES: readonly GasService[] = ['INVOICE_PDF', 'MAIL_SEND']

/**
 * Where a service answers and the secret its calls are signed with, `GAS_<service>_URL` and
 * `GAS_<service>_SECRET`, or `null` when either is missing and production can do without it.
 */
export function gasEndpoint(environment: Environment, service: GasService): SignedEndpoint | null {
  let secretName = `GAS_${service}_SECRET`
  let urlName = `GAS_${service}_URL`
  if (isProduction(environment) && REQUIRED_GAS_SERVICES.includes(service)) {
    return {
      secret: requiredVariable(environment, secretName),
      url: requiredVariable(environment, urlName),
    }
  }

  let secret = optionalVariable(environment, secretName)
  let url = optionalVariable(environment, urlName)
  return secret === '' || url === '' ? null : { secret, url }
}

/** The key the app account's refresh token is encrypted with: base64 of 32 bytes. */
export function tokenKey(environment: Environment): Buffer {
  return accountTokenKey(environment, 'TOKEN_KEY')
}

/**
 * The only account the app calls Google's APIs as, lower-cased; `fakturace.app@` on the configured
 * domain outside production.
 */
export function appAccountEmail(environment: Environment): string {
  return accountEmail(environment, 'APP_ACCOUNT_EMAIL', 'fakturace.app')
}

/**
 * The accountant's sheet by the ID in its address (`ACCOUNTING_SPREADSHEET_ID`), or `null` while it
 * is not set: only the job that writes it fails then. A whole address in its place refuses the
 * deployment.
 */
export function accountingSpreadsheetId(environment: Environment): string | null {
  let id = optionalVariable(environment, 'ACCOUNTING_SPREADSHEET_ID')
  if (id === '') return null
  if (!/^[\w-]+$/.test(id)) {
    throw new Error('ACCOUNTING_SPREADSHEET_ID musí být samotné ID z adresy tabulky.')
  }
  return id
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
  initialDomainAdminEmail(environment)
  googleCredentials(environment)
  sessionSecrets(environment)
  groupMembershipEndpoint(environment)
  tokenKey(environment)
  appAccountEmail(environment)
  accountingSpreadsheetId(environment)
  for (let service of REQUIRED_GAS_SERVICES) gasEndpoint(environment, service)
}
