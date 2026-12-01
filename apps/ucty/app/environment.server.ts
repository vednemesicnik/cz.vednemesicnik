import type { Environment } from '@vednemesicnik/server-kit/environment.ts'
import {
  appOrigin as signInOrigin,
  authorizedDomain,
  googleCredentials,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

import { databasePath } from './data/database.server.ts'

export { type Environment, isProduction } from '@vednemesicnik/server-kit/environment.ts'
export {
  authorizedDomain,
  type GoogleCredentials,
  googleCredentials,
  initialAdminEmail,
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
}
