/**
 * The account a donation came from, as a donor types it: a Czech number with its bank's code
 * (`19-2000145399/0800`) or an IBAN. Read the same way in the browser and on the server, and
 * checked by the digits every number carries for it, so a typo is found while the donor still has
 * the number before them.
 */

export type BankAccountProblem =
  /** A Czech number without the slash and the bank's code. */
  | 'bank-code'
  /** A Czech number whose digits do not fit together. */
  | 'czech-digits'
  /** Empty, or neither shape. */
  | 'format'
  /** An IBAN whose characters do not fit together. */
  | 'iban-digits'

export type BankAccountReading =
  /** `account` without spaces and without the zeros a number may be padded with. */
  { account: string; ok: true } | { ok: false; problem: BankAccountProblem }

const CZECH = /^(?:(\d{1,6})-)?(\d{1,10})\/(\d{4})$/
/* The number alone, or with a slash and a part of the code. */
const CZECH_WITHOUT_BANK = /^(?:\d{1,6}-)?\d{1,10}(?:\/\d{0,3})?$/
const IBAN_START = /^[A-Z]{2}\d{2}/
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/
const CZECH_IBAN_LENGTH = 24

/* The Czech National Bank's weights of a number's digits, the last digit's last; the sum has to
   divide by 11. A prefix takes the last six. */
const WEIGHTS = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1]

export function readBankAccount(typed: string): BankAccountReading {
  let account = typed
    .replace(/\s/g, '')
    .replace(/[‐‑‒–—]/g, '-')
    .toUpperCase()

  let czech = CZECH.exec(account)
  if (czech !== null) {
    let prefix = withoutPadding(czech[1] ?? '')
    let number = withoutPadding(czech[2]!)
    if (number === '' || !fitsWeights(prefix) || !fitsWeights(number)) {
      return { ok: false, problem: 'czech-digits' }
    }
    return { account: `${prefix === '' ? '' : `${prefix}-`}${number}/${czech[3]}`, ok: true }
  }
  if (CZECH_WITHOUT_BANK.test(account)) return { ok: false, problem: 'bank-code' }
  if (!IBAN_START.test(account)) return { ok: false, problem: 'format' }
  return isIban(account) ? { account, ok: true } : { ok: false, problem: 'iban-digits' }
}

/**
 * What tells two accounts apart, so a Czech number and its own IBAN are one.
 *
 * @param account As `readBankAccount` answers it.
 */
export function bankAccountIdentity(account: string): string {
  let czech = CZECH.exec(account)
  if (czech !== null) {
    return `CZ${czech[3]}${(czech[1] ?? '').padStart(6, '0')}${czech[2]!.padStart(10, '0')}`
  }
  return account.startsWith('CZ') ? `CZ${account.slice(4)}` : account
}

/** The account as a page shows it: an IBAN in fours, a Czech number as it is. */
export function shownBankAccount(account: string): string {
  return account.includes('/') ? account : account.replace(/(.{4})(?=.)/g, '$1 ')
}

function withoutPadding(digits: string): string {
  return digits.replace(/^0+/, '')
}

function fitsWeights(digits: string): boolean {
  let weights = WEIGHTS.slice(WEIGHTS.length - digits.length)
  let sum = 0
  for (let [index, weight] of weights.entries()) sum += Number(digits[index]) * weight
  return sum % 11 === 0
}

/* ISO 13616: the first four characters go last, each letter counts as two digits (A is 10), and
   the whole leaves 1 after division by 97. */
function isIban(account: string): boolean {
  if (!IBAN.test(account)) return false
  if (account.startsWith('CZ') && account.length !== CZECH_IBAN_LENGTH) return false
  let remainder = 0
  for (let character of account.slice(4) + account.slice(0, 4)) {
    for (let digit of String(Number.parseInt(character, 36))) {
      remainder = (remainder * 10 + Number(digit)) % 97
    }
  }
  return remainder === 1
}
