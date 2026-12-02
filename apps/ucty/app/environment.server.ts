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

import { databasePath } from './data/database.server.ts'
import { emailDomain, normalizeEmail } from './domain/email.ts'

export { type Environment, isProduction } from '@vednemesicnik/server-kit/environment.ts'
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
 * Every read that refuses a deployment, before anything is opened, so a host that started the
 * app keeps nothing of it. A variable production requires is read here as well as where it is
 * used.
 */
export function checkConfiguration(environment: Environment): void {
  databasePath(environment)
  appOrigin(environment)
  googleCredentials(environment)
  sessionSecrets(environment)

  /* An administrator off the domain could never sign in, and the app would list them at every
     start. */
  let domain = authorizedDomain(environment)
  let admin = adminEmail(environment)
  if (domain !== '' && admin !== '' && emailDomain(admin) !== domain) {
    throw new Error(`ADMIN_EMAIL musí být adresa na doméně ${domain}.`)
  }
}
