import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { BirthDateProblem } from '../../../domain/birth-date.ts'
import {
  CITY_MAX_LENGTH,
  COMPANY_NAME_MAX_LENGTH,
  type DonationFormErrors,
  STREET_MAX_LENGTH,
} from '../../../domain/donation-form.ts'
import { NAME_MAX_LENGTH } from '../../../domain/request-form.ts'

/** The fields whose errors only the server finds; the others' are in `donation-field-words.ts`. */
export type ServerCheckedField = Exclude<keyof DonationFormErrors, 'accounts' | 'companyNumber'>

const LONG = {
  city: tied`Zkraťte obec na nejvýš ${CITY_MAX_LENGTH} znaků.`,
  companyName: tied`Zkraťte název na nejvýš ${COMPANY_NAME_MAX_LENGTH} znaků.`,
  firstName: tied`Zkraťte jméno na nejvýš ${NAME_MAX_LENGTH} znaků.`,
  lastName: tied`Zkraťte příjmení na nejvýš ${NAME_MAX_LENGTH} znaků.`,
  message: tied`Zkraťte doplňující informace na nejvýš 1 000 znaků.`,
  street: tied`Zkraťte ulici a číslo na nejvýš ${STREET_MAX_LENGTH} znaků.`,
} as const

const MISSING = {
  city: tied`Napište obec.`,
  companyName: tied`Napište název právnické osoby.`,
  firstName: tied`Napište jméno.`,
  lastName: tied`Napište příjmení.`,
  street: tied`Napište ulici a číslo.`,
} as const

const BIRTH_DATE: Readonly<Record<BirthDateProblem, string>> = {
  calendar: tied`Zkontrolujte datum narození. Takový den v kalendáři není.`,
  format: tied`Napište datum narození, například 14. 5. 1990.`,
  year: tied`Zkontrolujte rok narození.`,
}

/** What the form says under a field the server refused (`10l`), or `undefined` for none. */
export function donationProblemText(
  errors: DonationFormErrors,
  field: ServerCheckedField,
): string | undefined {
  switch (field) {
    case 'birthDate':
      return errors.birthDate === undefined ? undefined : BIRTH_DATE[errors.birthDate]
    case 'email':
      return errors.email === undefined ? undefined : tied`Napište platnou e-mailovou adresu.`
    case 'message':
      return errors.message === undefined ? undefined : LONG.message
    case 'postalCode':
      return errors.postalCode === undefined ? undefined : tied`Napište pět číslic PSČ.`
    default: {
      let problem = errors[field]
      if (problem === undefined) return undefined
      return problem === 'long' ? LONG[field] : MISSING[field]
    }
  }
}
