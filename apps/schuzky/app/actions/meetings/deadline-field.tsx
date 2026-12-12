import type { Handle } from 'remix/component'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { FIELDS } from '../../domain/meeting-form.ts'
import { shortInputStyle } from './form-style.ts'

export type DeadlineFieldProps = {
  error?: string
  /** The page opens on it: it is the first one refused. */
  hasFocus: boolean
  /** Today in Prague, the first day it may be. */
  minDay: string
  value: string
}

/** _Hlasovat do_ (`12a`, `14f`): the last day of voting. */
export function DeadlineField(handle: Handle<DeadlineFieldProps>) {
  return () => {
    let { error, hasFocus, minDay, value } = handle.props
    return (
      <Field
        error={error}
        hint={tied`Den před koncem připomene aplikace hlasování těm, kdo ještě nehlasovali.`}
        id="deadline"
        isRequired
      >
        <FieldLabel>Hlasovat do</FieldLabel>
        <FieldInput
          autofocus={hasFocus || undefined}
          defaultValue={value}
          min={minDay}
          mix={shortInputStyle}
          name={FIELDS.deadline}
          type="date"
        />
      </Field>
    )
  }
}
