import type { Handle } from 'remix/component'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'

import {
  GROUP_NAME_LABEL,
  GROUP_NAME_PLACEHOLDER,
  GROUP_NOTE_HINT,
  GROUP_NOTE_LABEL,
  GROUP_NOTE_PLACEHOLDER,
} from '../../domain/artwork-group.ts'

export type GroupFieldsProps = {
  errors: { name: string | null; note: string | null }
  values: { name: string; note: string }
}

/**
 * _Název skupiny_ and _Poznámka pro grafika_ with their messages, the same in _Nová skupina_
 * (`12e`) and _Upravit skupinu_ (`12f`). Focus goes to the first field with a message, else to the
 * name.
 */
export function GroupFields(handle: Handle<GroupFieldsProps>) {
  return () => {
    let { errors, values } = handle.props
    return (
      <>
        <Field error={errors.name ?? undefined} id="group-name" isRequired>
          <FieldLabel>{GROUP_NAME_LABEL}</FieldLabel>
          <FieldInput
            autocomplete="off"
            autofocus={errors.name !== null || errors.note === null}
            defaultValue={values.name}
            name="name"
            placeholder={GROUP_NAME_PLACEHOLDER}
          />
        </Field>
        <Field
          error={errors.note ?? undefined}
          hint={errors.note === null ? GROUP_NOTE_HINT : undefined}
          id="group-note"
          isOptional
        >
          <FieldLabel>{GROUP_NOTE_LABEL}</FieldLabel>
          <FieldTextarea
            autofocus={errors.name === null && errors.note !== null ? true : undefined}
            defaultValue={values.note}
            name="note"
            placeholder={GROUP_NOTE_PLACEHOLDER}
            rows={3}
          />
        </Field>
      </>
    )
  }
}
