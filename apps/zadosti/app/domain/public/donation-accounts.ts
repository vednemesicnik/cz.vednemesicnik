import { type BankAccountProblem, bankAccountIdentity, readBankAccount } from './bank-account.ts'

/** The accounts of one donation (`10i`, `10j`), read as a list, in the browser and on the server. */

export const MAX_ACCOUNTS = 10

/** What is wrong with one account; `sameAs` is the place of the earlier one it repeats. */
export type AccountProblem = BankAccountProblem | { sameAs: number }

/**
 * Reads the accounts in the donor's order. An empty one is left out, unless every one is: the
 * first is then missing.
 *
 * @returns The accounts as they are stored, and what is wrong by each one's place in `typed`.
 */
export function readDonationAccounts(typed: readonly string[]): {
  accounts: string[]
  problems: Map<number, AccountProblem>
} {
  let hasNone = typed.every((value) => value.trim() === '')
  let accounts: string[] = []
  let places = new Map<string, number>()
  let problems = new Map<number, AccountProblem>()
  for (let [index, value] of typed.entries()) {
    if (value.trim() === '' && !(hasNone && index === 0)) continue
    let reading = readBankAccount(value)
    if (!reading.ok) {
      problems.set(index, reading.problem)
      continue
    }
    let identity = bankAccountIdentity(reading.account)
    let sameAs = places.get(identity)
    if (sameAs === undefined) {
      places.set(identity, index)
      accounts.push(reading.account)
    } else problems.set(index, { sameAs })
  }
  return { accounts, problems }
}
