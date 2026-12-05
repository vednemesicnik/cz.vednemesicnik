import {
  type Environment,
  isProduction,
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

import type { StatusCaller } from './api/signed-envelope.server.ts'
import { databasePath } from './data/database.server.ts'
import { emailDomain, normalizeEmail } from './domain/email.ts'
import { ENTRY_SOURCE_LABELS, type EntrySource } from './domain/entry-sources.ts'

export { type Environment, isProduction } from '@vednemesicnik/server-kit/environment.ts'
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
 * The app's configuration is the record `createUcty` was handed, never `process.env`
 * (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app,
 * `@vednemesicnik/server-kit/sign-in/environment.ts` the sign-in's variables). A variable is
 * read here, from that record.
 */

/** Where the app is reached; `http://localhost:44200` outside production without `APP_ORIGIN`. */
export function appOrigin(environment: Environment): string {
  return signInOrigin(environment, 'http://localhost:44200')
}

/**
 * The one administrator of Účty, and the address their notices go to and the applicants answer
 * (product decisions 1 and 6), trimmed and lower-cased. Required in production; elsewhere empty
 * lists nobody. A value that is not one address, with something on each side of a single `@`,
 * is refused.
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
  if (value !== '' && !/^[^@\s]+@[^@\s]+$/.test(value)) {
    throw new Error('ADMIN_EMAIL musí být jedna e-mailová adresa.')
  }
  return value
}

/**
 * The e-mails the public page may start in a day, the codes and their resends (product § Limits).
 * It keeps a stranger from spending `ucty@`'s Apps Script quota, which the administrator's e-mails
 * need too.
 */
export const DEFAULT_PUBLIC_MAIL_PER_DAY = 100

export function publicMailPerDay(environment: Environment): number {
  return publicMailPerDayOr(environment, DEFAULT_PUBLIC_MAIL_PER_DAY)
}

/**
 * The apps that may send a person here with `?from=` and where each leads back, from
 * `ENTRY_SOURCES` (`schuzky=https://schuzky.vednemesicnik.cz`, comma-separated). Empty means
 * none. A key the app has no button label for, or a way back that is not an address (`https` in
 * production), refuses the deployment: a typo there would quietly drop the way back.
 */
export function entrySources(environment: Environment): EntrySource[] {
  let value = optionalVariable(environment, 'ENTRY_SOURCES')
  if (value.trim() === '') return []
  return value.split(',').map((entry) => {
    let separator = entry.indexOf('=')
    let key = entry.slice(0, separator).trim()
    let url = entry.slice(separator + 1).trim()
    let label = ENTRY_SOURCE_LABELS[key]?.back
    if (separator === -1 || label === undefined) {
      throw new Error(`ENTRY_SOURCES zná jen ${Object.keys(ENTRY_SOURCE_LABELS).join(', ')}.`)
    }
    let protocol = URL.canParse(url) ? new URL(url).protocol : ''
    let isAllowed = protocol === 'https:' || (!isProduction(environment) && protocol === 'http:')
    if (!isAllowed) throw new Error(`ENTRY_SOURCES: ${key} nemá platnou adresu pro návrat.`)
    return { key, label, url }
  })
}

/* An HMAC key shorter than this is a password someone typed, not a secret. */
const STATUS_SECRET_MIN_LENGTH = 32

const STATUS_SECRET = /^STATUS_SECRET_([A-Z0-9_]+)$/

/**
 * The apps that may ask the status API, one per `STATUS_SECRET_<CALLER>` that is set, named by
 * the suffix in lower case (`STATUS_SECRET_SCHUZKY` → `schuzky`). None means every call is
 * refused. A secret shorter than 32 characters refuses the deployment.
 */
export function statusCallers(environment: Environment): StatusCaller[] {
  return Object.keys(environment)
    .toSorted()
    .flatMap((name) => {
      let caller = STATUS_SECRET.exec(name)?.[1]
      let secret = optionalVariable(environment, name)
      if (caller === undefined || secret === '') return []
      if (secret.length < STATUS_SECRET_MIN_LENGTH) {
        throw new Error(`${name} musí mít aspoň ${STATUS_SECRET_MIN_LENGTH} znaků.`)
      }
      return [{ name: caller.toLowerCase(), secret }]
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
  googleCredentials(environment)
  sessionSecrets(environment)
  mailSendEndpoint(environment)
  publicMailPerDay(environment)
  entrySources(environment)
  statusCallers(environment)

  /* An administrator off the domain could never sign in, and the app would list them at every
     start. */
  let domain = authorizedDomain(environment)
  let admin = adminEmail(environment)
  if (domain !== '' && admin !== '' && emailDomain(admin) !== domain) {
    throw new Error(`ADMIN_EMAIL musí být adresa na doméně ${domain}.`)
  }
}
