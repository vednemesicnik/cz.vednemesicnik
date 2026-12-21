import type { Handle } from 'remix/component'
import { clientEntry, on } from 'remix/component'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'

import {
  type CompanyNumberProblem,
  readCompanyNumber,
} from '../../../../domain/public/company-number.ts'
import {
  COMPANY_NUMBER_HINT,
  COMPANY_NUMBER_LABEL,
  companyNumberProblemText,
} from '../../../../domain/public/donation-field-words.ts'
import { createAfterPress } from '../../../../ui/public/after-press.ts'

export type CompanyNumberFieldProps = {
  /** The server's answer puts the focus here. */
  hasFocus: boolean
  /** What the server found wrong, or `null`. */
  problem: CompanyNumberProblem | null
  value: string
}

/**
 * _IČO_ (`10j`), checked when the donor leaves the field, while the number they copy is still
 * before them, and by the server again. An empty field left says nothing, and an error goes as
 * soon as the number fits.
 */
export const CompanyNumberField = clientEntry(
  import.meta.url,
  function CompanyNumberField(handle: Handle<CompanyNumberFieldProps>) {
    let shown = handle.props
    let { problem } = handle.props
    let isFromServer = problem !== null
    let afterPress = createAfterPress(handle.signal)

    function show(next: CompanyNumberProblem | null): void {
      if (next === problem) return
      problem = next
      isFromServer = false
      handle.update()
    }

    function check(value: string): CompanyNumberProblem | null {
      let reading = readCompanyNumber(value)
      return value.trim() === '' || reading.ok ? null : reading.problem
    }

    return () => {
      let { hasFocus, value } = handle.props
      if (handle.props !== shown && handle.props.problem !== shown.problem) {
        problem = handle.props.problem
        isFromServer = problem !== null
      }
      shown = handle.props

      return (
        <Field
          error={problem === null ? undefined : companyNumberProblemText(problem)}
          hint={COMPANY_NUMBER_HINT}
          id="donation-company-number"
          isErrorReplacedByNoAnswer={isFromServer}
          isRequired
        >
          <FieldLabel>{COMPANY_NUMBER_LABEL}</FieldLabel>
          <FieldInput
            autocomplete="off"
            autofocus={hasFocus ? true : undefined}
            defaultValue={value}
            inputMode="numeric"
            mix={[
              on<HTMLInputElement, 'blur'>('blur', (event) => {
                let left = event.currentTarget.value
                afterPress(() => show(check(left)))
              }),
              on<HTMLInputElement, 'input'>('input', (event) => {
                if (problem !== null && readCompanyNumber(event.currentTarget.value).ok) show(null)
              }),
            ]}
            name="companyNumber"
            type="text"
          />
        </Field>
      )
    }
  },
)
