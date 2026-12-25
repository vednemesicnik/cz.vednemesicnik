import type { Handle } from 'remix/component'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipFormErrors, MembershipFormValues } from '../../../domain/membership-form.ts'
import { namesStyle } from '../form-layout.ts'
import { membershipProblemText } from './problem-text.ts'

export type DetailsFieldsProps = {
  /** What the e-mail's hint promises: a code, or one only for a changed address. */
  emailHint: string
  errors: MembershipFormErrors
  /** What the fields show filled in, or `null` for an empty form. */
  values: MembershipFormValues | null
}

/* The page's order, in which the first field in error takes the focus (`10r`). */
const FIELDS = ['firstName', 'lastName', 'birthDate', 'address', 'email', 'phone'] as const

type FieldAttributes = {
  autocomplete: 'bday' | 'email' | 'family-name' | 'given-name' | 'street-address' | 'tel'
  hint?: string
  isOptional?: boolean
  label: string
  type?: 'email' | 'tel' | 'text'
}

/**
 * The six fields of an application for membership, the same when it is filled in (`10q`) and
 * when it is corrected (`10v`). None has a `maxlength`: a text over a limit comes back whole with
 * what to mend, and the browser cuts nothing.
 */
export function DetailsFields(handle: Handle<DetailsFieldsProps>) {
  return () => {
    let { emailHint, errors, values } = handle.props
    let firstInError = FIELDS.find((name) => errors[name] !== undefined)

    function field(name: (typeof FIELDS)[number], attributes: FieldAttributes) {
      let { autocomplete, hint, isOptional, label, type = 'text' } = attributes
      return (
        <Field
          error={membershipProblemText(errors, name)}
          hint={hint}
          isErrorReplacedByNoAnswer
          isOptional={isOptional}
          isRequired={isOptional !== true}
        >
          <FieldLabel>{label}</FieldLabel>
          <FieldInput
            autocomplete={autocomplete}
            autofocus={name === firstInError ? true : undefined}
            defaultValue={values?.[name] ?? ''}
            name={name}
            type={type}
          />
        </Field>
      )
    }

    return (
      <>
        <div mix={namesStyle}>
          {field('firstName', { autocomplete: 'given-name', label: 'Jméno' })}
          {field('lastName', { autocomplete: 'family-name', label: 'Příjmení' })}
        </div>
        {field('birthDate', {
          autocomplete: 'bday',
          hint: tied`Den, měsíc a rok, například 14. 5. 2009. Pokud vám ještě není 18 let, musí prohlášení podepsat i váš zákonný zástupce.`,
          label: 'Datum narození',
        })}
        {field('address', {
          autocomplete: 'street-address',
          hint: tied`Ulice a číslo, PSČ a obec.`,
          label: 'Adresa trvalého bydliště',
        })}
        {field('email', {
          autocomplete: 'email',
          hint: emailHint,
          label: 'Kontaktní e-mail',
          type: 'email',
        })}
        {field('phone', { autocomplete: 'tel', isOptional: true, label: 'Telefon', type: 'tel' })}
      </>
    )
  }
}
