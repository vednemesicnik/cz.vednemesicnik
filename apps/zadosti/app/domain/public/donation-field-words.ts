import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { CompanyNumberProblem } from './company-number.ts'
import type { AccountProblem } from './donation-accounts.ts'

/** What the donor's form says of the fields the browser checks too (`10j`, `10l`). */

export const ADD_ACCOUNT_LABEL = 'Přidat účet'
export const REMOVE_ACCOUNT_LABEL = 'Odebrat'
export const ACCOUNT_LIMIT_NOTE = tied`Žádost může mít nejvýš 10 účtů.`

export const COMPANY_NUMBER_LABEL = 'IČO'
export const COMPANY_NUMBER_HINT = 'Osm číslic.'

/** The label of an account's field, with its number once there is another. */
export function accountLabel(number: number, count: number): string {
  return count === 1 ? 'Číslo účtu' : tied`Číslo účtu ${number}`
}

/** What a reader hears for _Odebrat_ of one account. */
export function removeAccountName(number: number): string {
  return tied`Odebrat účet ${number}`
}

export function accountProblemText(problem: AccountProblem): string {
  if (typeof problem === 'object') {
    return tied`Napište jiné číslo účtu, nebo toto pole odeberte. Stejné číslo je v poli „Číslo účtu ${problem.sameAs + 1}“.`
  }
  switch (problem) {
    case 'bank-code':
      return tied`Doplňte za číslo účtu lomítko a kód banky.`
    case 'czech-digits':
      return tied`Zkontrolujte číslo účtu. Některá číslice nesedí.`
    case 'format':
      return tied`Napište číslo účtu ve tvaru 1234567899/0800 nebo jako IBAN.`
    case 'iban-digits':
      return tied`Zkontrolujte IBAN. Některý znak nesedí.`
  }
}

export function companyNumberProblemText(problem: CompanyNumberProblem): string {
  return problem === 'digits'
    ? tied`Zkontrolujte IČO. Některá číslice nesedí.`
    : tied`Napište osm číslic IČO.`
}
