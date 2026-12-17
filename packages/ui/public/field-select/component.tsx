import type { Handle, Props } from 'remix/component'

import { inputStyle } from '../field-control-style.ts'
import { Field } from '../field/component.tsx'

export type FieldSelectProps = Omit<
  Props<'select'>,
  'aria-describedby' | 'aria-invalid' | 'class' | 'id' | 'multiple' | 'role' | 'size'
>

/**
 * The choice of one option from a few of a `Field`, a native single `<select>` with the input's
 * look, named by its label, described by its error and hint, and invalid as the field says. Its
 * other attributes reach the `<select>`, its `<option>`s as children.
 */
export function FieldSelect(handle: Handle<FieldSelectProps>) {
  return () => {
    let { controlId, describedBy, isInvalid, isRequired } = handle.context.get(Field)
    let { mix, required, ...attributes } = handle.props
    return (
      <select
        {...attributes}
        aria-describedby={describedBy}
        aria-invalid={isInvalid ? 'true' : undefined}
        data-invalid={isInvalid ? '' : undefined}
        id={controlId}
        mix={[inputStyle, mix]}
        required={isRequired || required === true || undefined}
      />
    )
  }
}
