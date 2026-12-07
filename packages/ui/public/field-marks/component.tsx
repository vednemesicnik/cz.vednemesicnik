import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { tied } from '../typography.ts'

/* The design system's `.vdm-field__optional`; the asterisk keeps the label's colour and weight. */
const optionalStyle = css({
  color: 'var(--text-tertiary)',
  fontWeight: 'var(--font-weight-regular)',
})

/**
 * The mark after a field's label or a group's legend: the asterisk, hidden from a screen reader,
 * which hears `required` on the control instead, or `(nepovinné)`.
 */
export function FieldMarks(handle: Handle<{ isOptional: boolean; isRequired: boolean }>) {
  return () => {
    let { isOptional, isRequired } = handle.props
    if (isRequired) {
      return (
        <>
          {' '}
          <span aria-hidden="true" data-field-required="">
            *
          </span>
        </>
      )
    }
    if (isOptional) {
      return (
        <>
          {' '}
          <span data-field-optional="" mix={optionalStyle}>
            {tied`(nepovinné)`}
          </span>
        </>
      )
    }
    return null
  }
}
