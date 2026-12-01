import type { Environment } from '@vednemesicnik/server-kit/environment.ts'

import { databasePath } from './data/database.server.ts'

export { type Environment, isProduction } from '@vednemesicnik/server-kit/environment.ts'

/*
 * The app's configuration is the record `createUcty` was handed, never `process.env`
 * (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app). A variable
 * is read here, from that record.
 */

/**
 * Every read that refuses a deployment, before anything is opened, so a host that started the
 * app keeps nothing of it. A variable production requires is read here as well as where it is
 * used.
 */
export function checkConfiguration(environment: Environment): void {
  databasePath(environment)
}
