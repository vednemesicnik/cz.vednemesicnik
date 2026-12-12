import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { tied } from '../typography.ts'

/* The design system's `.vdm-field__optional`. */
const optionalStyle = css({
  color: 'var(--text-tertiary)',
  fontWeight: 'var(--font-weight-regular)',
})

/**
 * `(nepovinné)` after a field's label. `FieldMarks` draws it for an optional field; a form that
 * makes a required field optional by its own state draws it hidden and shows it in place of the
 * asterisk (`[data-field-required]`).
 */
export function FieldOptional(_handle: Handle) {
  return () => (
    <span data-field-optional="" mix={optionalStyle}>
      {tied`(nepovinné)`}
    </span>
  )
}
