import { type Environment, isProduction, optionalVariable } from './environment.ts'

/** Where another app is asked. */
export type AppAddress = {
  origin: string
  /** The address without a trailing slash, for a contract's path to be added to it. */
  url: string
}

/**
 * The address of another app this one calls, read from the variable `name`.
 *
 * @returns The address, or `null` when the variable is unset or empty.
 * @throws When it is not an address, or is not `https:` in production, where `http:` would send
 *   the call's content in the clear; either refuses the deployment.
 */
export function appAddress(environment: Environment, name: string): AppAddress | null {
  let address = optionalVariable(environment, name)
  if (address === '') return null
  if (!URL.canParse(address)) throw new Error(`${name} není adresa.`)
  let { origin, protocol } = new URL(address)
  if (protocol !== 'https:' && (protocol !== 'http:' || isProduction(environment))) {
    throw new Error(`${name} musí začínat https://.`)
  }
  return { origin, url: address.replace(/\/+$/, '') }
}
