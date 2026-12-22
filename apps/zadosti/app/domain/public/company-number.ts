/**
 * The number the state gives a company or a sole trader (IČO), as a donor types it: eight digits,
 * the last of which checks the others.
 */

export type CompanyNumberProblem =
  /** The digits do not fit together. */
  | 'digits'
  /** Not eight digits. */
  | 'format'

export type CompanyNumberReading =
  | { number: string; ok: true }
  | { ok: false; problem: CompanyNumberProblem }

export function readCompanyNumber(typed: string): CompanyNumberReading {
  let number = typed.replace(/\s/g, '')
  if (!/^\d{8}$/.test(number)) return { ok: false, problem: 'format' }
  let sum = 0
  for (let index = 0; index < 7; index += 1) sum += Number(number[index]) * (8 - index)
  let isWhole = Number(number[7]) === (11 - (sum % 11)) % 10
  return isWhole ? { number, ok: true } : { ok: false, problem: 'digits' }
}
