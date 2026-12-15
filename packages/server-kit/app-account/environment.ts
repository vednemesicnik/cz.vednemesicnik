import {
  type Environment,
  isProduction,
  optionalVariable,
  requiredVariable,
} from '../environment.ts'
import { authorizedDomain } from '../sign-in/environment.ts'

/* The variables of the Google account an app works as. Each app names its own. */

/*
 * Development only: a fixed key, so a local database keeps working across restarts. Production
 * refuses to start without its own.
 */
const DEVELOPMENT_TOKEN_KEY = Buffer.alloc(32, 7)

/**
 * The key the account's refresh token is encrypted with, from the variable `name`: base64 of 32
 * bytes.
 *
 * A key of another length is refused even outside production, because it would encrypt nothing
 * the production key could read and hide the mistake until the deployment.
 */
export function accountTokenKey(environment: Environment, name: string): Buffer {
  let value = isProduction(environment)
    ? requiredVariable(environment, name)
    : optionalVariable(environment, name)
  if (value === '') return DEVELOPMENT_TOKEN_KEY

  let key = Buffer.from(value, 'base64')
  if (key.length !== 32) {
    throw new Error(`Proměnná ${name} musí být base64 32 bajtů.`)
  }
  return key
}

/**
 * The only account the app accepts as its own, from the variable `name`, lower-cased. Outside
 * production it is `mailbox` on the configured domain.
 *
 * @param mailbox The part before the `@`, such as `publikace.app`.
 */
export function accountEmail(environment: Environment, name: string, mailbox: string): string {
  if (isProduction(environment)) return requiredVariable(environment, name).toLowerCase()
  return optionalVariable(
    environment,
    name,
    `${mailbox}@${authorizedDomain(environment)}`,
  ).toLowerCase()
}
