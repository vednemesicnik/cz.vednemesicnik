import type { Handle } from 'remix/component'

import { FieldOptional } from '../field-optional/component.tsx'

/**
 * The mark after a field's label or a group's legend: the asterisk, hidden from a screen reader,
 * which hears `required` on the control instead, or `(nepovinné)`. The asterisk keeps the label's
 * colour and weight, and carries `data-field-required` for a form that hides it by its own state.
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
          <FieldOptional />
        </>
      )
    }
    return null
  }
}
