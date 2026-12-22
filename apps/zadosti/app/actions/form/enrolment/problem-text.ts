import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  ENROLMENT_NAME_MAX_LENGTH,
  type EnrolmentFormErrors,
} from '../../../domain/enrolment-form.ts'

/** What the form says under a field the server refused (`10o`), or `undefined` for none. */
export function enrolmentProblemText(
  errors: EnrolmentFormErrors,
  field: keyof EnrolmentFormErrors,
): string | undefined {
  if (errors[field] === undefined) return undefined
  switch (field) {
    case 'email':
      return tied`Napište platnou e-mailovou adresu.`
    case 'firstName':
      return errors.firstName === 'long'
        ? tied`Zkraťte jméno na nejvýš ${ENROLMENT_NAME_MAX_LENGTH} znaků.`
        : tied`Napište jméno.`
    case 'interest':
      return tied`Zkraťte text na nejvýš 1\u00a0000 znaků.`
    case 'lastName':
      return errors.lastName === 'long'
        ? tied`Zkraťte příjmení na nejvýš ${ENROLMENT_NAME_MAX_LENGTH} znaků.`
        : tied`Napište příjmení.`
    case 'phone':
      return errors.phone === 'missing'
        ? tied`Napište telefonní číslo.`
        : tied`Napište číslo například ve tvaru 604\u00a0123\u00a0456 nebo +420\u00a0604\u00a0123\u00a0456.`
  }
}
