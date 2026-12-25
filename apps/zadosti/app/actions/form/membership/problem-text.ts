import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  MEMBERSHIP_ADDRESS_MAX_LENGTH,
  MEMBERSHIP_NAME_MAX_LENGTH,
  type MembershipFormErrors,
} from '../../../domain/membership-form.ts'

/** What the form says under a field the server refused (`10r`), or `undefined` for none. */
export function membershipProblemText(
  errors: MembershipFormErrors,
  field: keyof MembershipFormErrors,
): string | undefined {
  if (errors[field] === undefined) return undefined
  switch (field) {
    case 'address':
      return errors.address === 'long'
        ? tied`Zkraťte adresu na nejvýš ${MEMBERSHIP_ADDRESS_MAX_LENGTH} znaků.`
        : tied`Napište adresu trvalého bydliště.`
    case 'birthDate':
      switch (errors.birthDate) {
        case 'calendar':
          return tied`Zkontrolujte datum narození. Takový den v kalendáři není.`
        case 'year':
          return tied`Zkontrolujte rok narození.`
        default:
          return tied`Napište datum narození, například 14. 5. 2009.`
      }
    case 'email':
      return tied`Napište platnou e-mailovou adresu.`
    case 'firstName':
      return errors.firstName === 'long'
        ? tied`Zkraťte jméno na nejvýš ${MEMBERSHIP_NAME_MAX_LENGTH} znaků.`
        : tied`Napište jméno.`
    case 'lastName':
      return errors.lastName === 'long'
        ? tied`Zkraťte příjmení na nejvýš ${MEMBERSHIP_NAME_MAX_LENGTH} znaků.`
        : tied`Napište příjmení.`
    case 'phone':
      return tied`Napište číslo například ve tvaru 604\u00a0123\u00a0456 nebo +420\u00a0604\u00a0123\u00a0456.`
  }
}
