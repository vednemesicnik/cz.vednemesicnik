import { accountEmail, accountTokenKey } from '@vednemesicnik/server-kit/app-account/environment.ts'
import {
  type Environment,
  isProduction,
  isUnreleased,
  optionalVariable,
  requiredVariable,
} from '@vednemesicnik/server-kit/environment.ts'
import {
  appOrigin as signInOrigin,
  authorizedDomain,
  googleCredentials,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

import {
  mailSendEndpoint,
  publicMailPerDay as publicMailPerDayOr,
} from '@vednemesicnik/server-kit/mail/environment.ts'

import { type AppAddress, appAddress } from '@vednemesicnik/server-kit/app-address.ts'
import type { GroupMembershipEndpoint } from '@vednemesicnik/server-kit/sign-in/environment.ts'
import { envelopeSecret } from '@vednemesicnik/server-kit/envelope-secret.ts'
import { portalCallers } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'
import { databasePath } from './data/database.server.ts'
import { emailDomain, normalizeEmail } from './domain/email.ts'

export {
  type Environment,
  isProduction,
  isUnreleased,
} from '@vednemesicnik/server-kit/environment.ts'
export { portalCallers } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
export {
  type MailSendEndpoint,
  mailSendEndpoint,
} from '@vednemesicnik/server-kit/mail/environment.ts'
export {
  authorizedDomain,
  type GoogleCredentials,
  googleCredentials,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

/*
 * The app's configuration is the record `createZadosti` was handed, never `process.env`
 * (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app,
 * `@vednemesicnik/server-kit/sign-in/environment.ts` the sign-in's variables). A variable is
 * read here, from that record.
 */

/** Where the app is reached; `http://localhost:44200` outside production without `APP_ORIGIN`. */
export function appOrigin(environment: Environment): string {
  return signInOrigin(environment, 'http://localhost:44200')
}

/**
 * The one administrator of Žádosti, and the address their notices go to and the applicants answer
 * (product decisions 1 and 6), trimmed and lower-cased. Required in production; elsewhere empty
 * lists nobody. A value without the shape of one address (`isEmailShaped`) is refused.
 */
export function adminEmail(environment: Environment): string {
  let value = normalizeEmail(
    isProduction(environment)
      ? requiredVariable(environment, 'ADMIN_EMAIL')
      : optionalVariable(environment, 'ADMIN_EMAIL'),
  )
  if (value === '' && isProduction(environment)) {
    throw new Error('Chybí povinná proměnná prostředí ADMIN_EMAIL.')
  }
  if (value !== '' && !isEmailShaped(value)) {
    throw new Error('ADMIN_EMAIL musí být jedna e-mailová adresa.')
  }
  return value
}

/**
 * The e-mails the public page may start in a day, the codes and their resends (product § Limits).
 * It keeps a stranger from spending `zadosti@`'s Apps Script quota, which the administrator's e-mails
 * need too.
 */
export const DEFAULT_PUBLIC_MAIL_PER_DAY = 100

export function publicMailPerDay(environment: Environment): number {
  return publicMailPerDayOr(environment, DEFAULT_PUBLIC_MAIL_PER_DAY)
}

/**
 * The membership script (`GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET`), which says
 * who is in a kind's group, or `null` while neither is set. Optional in production too: without
 * it the account requests are the administrator's alone and no group can be set, so a deployment
 * runs as before it was connected. One set without the other refuses the deployment.
 */
export function membershipEndpoint(environment: Environment): GroupMembershipEndpoint | null {
  let url = optionalVariable(environment, 'GAS_GROUP_MEMBERSHIP_URL')
  let secret = optionalVariable(environment, 'GAS_GROUP_MEMBERSHIP_SECRET')
  if (url === '' && secret === '') return null
  if (url === '' || secret === '') {
    throw new Error(
      'GAS_GROUP_MEMBERSHIP_URL a GAS_GROUP_MEMBERSHIP_SECRET se nastavují obě, nebo ani jedna.',
    )
  }
  return { secret, url }
}

/** The key the app account's refresh token is encrypted with: base64 of 32 bytes. */
export function tokenKey(environment: Environment): Buffer {
  return accountTokenKey(environment, 'TOKEN_KEY')
}

/**
 * The only account an admission is filed as, lower-cased; `zadosti.app@` on the configured domain
 * outside production.
 */
export function appAccountEmail(environment: Environment): string {
  return accountEmail(environment, 'APP_ACCOUNT_EMAIL', 'zadosti.app')
}

/** Where the association keeps its members, by the IDs Google gave each. */
export type RegisterIds = {
  /** The folder with a folder of signed declarations for each year. */
  folderId: string
  /** The members' sheet. */
  spreadsheetId: string
}

/**
 * The members' sheet and the folder of their declarations (`MEMBERSHIP_SPREADSHEET_ID`,
 * `MEMBERSHIP_FOLDER_ID`), or `null` while neither is set, which production refuses: no admission
 * can then be recorded. One without the other, or an address in place of an ID, refuses the
 * deployment.
 */
export function registerIds(environment: Environment): RegisterIds | null {
  let read = isProduction(environment) ? requiredVariable : optionalVariable
  let folderId = read(environment, 'MEMBERSHIP_FOLDER_ID')
  let spreadsheetId = read(environment, 'MEMBERSHIP_SPREADSHEET_ID')
  if (folderId === '' && spreadsheetId === '') return null
  if (![folderId, spreadsheetId].every((id) => /^[\w-]+$/.test(id))) {
    throw new Error(
      'MEMBERSHIP_FOLDER_ID a MEMBERSHIP_SPREADSHEET_ID musí být obě nastavené, každá na samotné ID z adresy.',
    )
  }
  return { folderId, spreadsheetId }
}

const STATUS_SECRET = /^STATUS_SECRET_([A-Z0-9_]+)$/

/**
 * The apps that may ask the status API, one per `STATUS_SECRET_<CALLER>` that is set, named by
 * the suffix in lower case (`STATUS_SECRET_SCHUZKY` → `schuzky`). None means every call is
 * refused. A secret shorter than 32 characters refuses the deployment.
 */
export function statusCallers(environment: Environment): EnvelopeCaller[] {
  return Object.keys(environment)
    .toSorted()
    .flatMap((name) => {
      let caller = STATUS_SECRET.exec(name)?.[1]
      if (caller === undefined) return []
      let secret = envelopeSecret(environment, name)
      return secret === null ? [] : [{ name: caller.toLowerCase(), secret }]
    })
}

/** Publikace's roster: where it is asked and the secret the calls are signed with. */
export type RosterSource = AppAddress & { secret: string }

/**
 * The newsroom's roster in Publikace (`ROSTER_SOURCE_URL`, `ROSTER_SOURCE_SECRET`), which an
 * accepted enrolment is written to, or `null` while neither is set: the app then takes no
 * enrolments. One set without the other refuses the deployment, as does a short secret.
 */
export function rosterSource(environment: Environment): RosterSource | null {
  let address = appAddress(environment, 'ROSTER_SOURCE_URL')
  let secret = envelopeSecret(environment, 'ROSTER_SOURCE_SECRET')
  if (address === null && secret === null) return null
  if (address === null || secret === null) {
    throw new Error('ROSTER_SOURCE_URL a ROSTER_SOURCE_SECRET se nastavují obě, nebo ani jedna.')
  }
  return { ...address, secret }
}

/**
 * Every read that refuses a deployment, before anything is opened, so a host that started the
 * app keeps nothing of it. A variable production requires is read here as well as where it is
 * used.
 */
export function checkConfiguration(environment: Environment): void {
  databasePath(environment)
  appOrigin(environment)
  googleCredentials(environment)
  sessionSecrets(environment)
  mailSendEndpoint(environment)
  publicMailPerDay(environment)
  statusCallers(environment)
  portalCallers(environment)
  membershipEndpoint(environment)
  rosterSource(environment)
  /* Read only where the applications for membership are taken, so production does not need them
     before it takes them. */
  if (isUnreleased(environment)) {
    appAccountEmail(environment)
    tokenKey(environment)
    registerIds(environment)
  }

  /* An administrator off the domain could never sign in, and the app would list them at every
     start. */
  let domain = authorizedDomain(environment)
  let admin = adminEmail(environment)
  if (domain !== '' && admin !== '' && emailDomain(admin) !== domain) {
    throw new Error(`ADMIN_EMAIL musí být adresa na doméně ${domain}.`)
  }
}
