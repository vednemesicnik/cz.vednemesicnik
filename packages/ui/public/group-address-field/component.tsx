import type { Handle, RemixNode } from 'remix/component'

import { FieldInput } from '../field-input/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { Field } from '../field/component.tsx'

export type GroupAddressFieldProps = {
  /** The focus starts here: the form's first field, or the first one refused. */
  autofocus?: boolean
  /** Without the `@`. */
  domain: string
  error?: string
  /** What setting the group does to people. */
  hint: RemixNode
  /** The field's own key, where a message may appear above it (`Field`). */
  id?: string
  isRequired?: boolean
  value: string
}

/** The address of a thing's Google group in a dialog of Settings, sent as `group`. */
export function GroupAddressField(handle: Handle<GroupAddressFieldProps>) {
  return () => {
    let { autofocus, domain, error, hint, id, isRequired, value } = handle.props
    return (
      <Field error={error} hint={hint} id={id} isRequired={isRequired}>
        <FieldLabel>Skupina Google</FieldLabel>
        <FieldInput
          autocapitalize="none"
          autocomplete="off"
          autocorrect="off"
          autofocus={autofocus === true ? true : undefined}
          name="group"
          placeholder={`skupina@${domain}`}
          spellcheck={false}
          type="email"
          value={value}
        />
      </Field>
    )
  }
}
