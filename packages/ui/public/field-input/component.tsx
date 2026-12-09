import type { Handle, Props } from 'remix/component'

import { inputStyle } from '../field-control-style.ts'
import { Field } from '../field/component.tsx'

export type FieldInputProps = Omit<
  Props<'input'>,
  'aria-describedby' | 'aria-invalid' | 'class' | 'id' | 'list' | 'role' | 'type'
> & {
  /** A code copied by hand from an e-mail, in a fixed-width face with space between its characters. */
  isCode?: boolean
  /**
   * Read-only in the locked look, while the form waits on its answer; the reason stands in the
   * hint. `PendingSubmit` locks a field the same way, by `data-locked`.
   */
  isLocked?: boolean
  /**
   * The input's kind: `text` unless given. A date or a time opens the system's own picker on a
   * phone (`12c`).
   */
  type?: 'date' | 'email' | 'number' | 'search' | 'tel' | 'text' | 'time' | 'url'
}

/**
 * The text input of a `Field`: named by its label, described by its error and hint, `required`
 * where the field asks for the asterisk, and invalid as the field says. Its other attributes
 * reach the `<input>`, a `mix` included.
 */
export function FieldInput(handle: Handle<FieldInputProps>) {
  return () => {
    let { controlId, describedBy, isInvalid, isRequired } = handle.context.get(Field)
    let { isCode, isLocked, mix, readOnly, required, type = 'text', ...attributes } = handle.props
    return (
      <input
        {...attributes}
        aria-describedby={describedBy}
        aria-invalid={isInvalid ? 'true' : undefined}
        data-code={isCode === true ? '' : undefined}
        data-invalid={isInvalid ? '' : undefined}
        data-locked={isLocked === true ? '' : undefined}
        id={controlId}
        mix={[inputStyle, mix]}
        readOnly={isLocked === true || readOnly}
        required={isRequired || required === true || undefined}
        // No role is given, so any of these kinds is valid; the input's typing pairs a role with
        // one kind at a time and cannot take the union as it is.
        type={type as 'text'}
      />
    )
  }
}
