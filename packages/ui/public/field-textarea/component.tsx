import type { Handle, Props } from 'remix/component'

import { textareaStyle } from '../field-control-style.ts'
import { Field } from '../field/component.tsx'

export type FieldTextareaProps = Omit<
  Props<'textarea'>,
  'aria-describedby' | 'aria-invalid' | 'class' | 'id'
> & {
  /** As `FieldInput`'s: read-only in the locked look while the form waits on its answer. */
  isLocked?: boolean
}

/**
 * The multi-line control of a `Field`, paired with its label, error and hint as `FieldInput` is.
 * Its other attributes reach the `<textarea>`, a `mix` included.
 */
export function FieldTextarea(handle: Handle<FieldTextareaProps>) {
  return () => {
    let { controlId, describedBy, isInvalid, isRequired } = handle.context.get(Field)
    let { isLocked, mix, readOnly, required, ...attributes } = handle.props
    return (
      <textarea
        {...attributes}
        aria-describedby={describedBy}
        aria-invalid={isInvalid ? 'true' : undefined}
        data-invalid={isInvalid ? '' : undefined}
        data-locked={isLocked === true ? '' : undefined}
        id={controlId}
        mix={[textareaStyle, mix]}
        readOnly={isLocked === true || readOnly}
        required={isRequired || required === true || undefined}
      />
    )
  }
}
