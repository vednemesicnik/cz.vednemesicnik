/** The two parts of an account's address, as an app's sentences and cards write them. */

/** `publikace.app@`: the account as the shorter sentences name it. */
export function shortAccount(email: string): string {
  let at = email.indexOf('@')
  return at === -1 ? email : email.slice(0, at + 1)
}

/** The domain part, without the `@`. */
export function accountDomain(email: string): string {
  let at = email.indexOf('@')
  return at === -1 ? '' : email.slice(at + 1)
}
