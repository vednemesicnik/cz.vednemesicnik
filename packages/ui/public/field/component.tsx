import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { fieldErrorStyle, fieldHintStyle } from '../field-note-style.ts'
import { SharedHint } from '../shared-hint/component.tsx'

export type FieldProps = Omit<Props<'div'>, 'children' | 'class' | 'id'> & {
  /** `FieldLabel`, then the control: `FieldInput` or `FieldTextarea`. */
  children?: RemixNode
  /** Why the value was refused, under the control and before the hint. */
  error?: string
  /** The line under the control; left out where an error takes its place. */
  hint?: RemixNode
  /**
   * The control's id, where the page reaches it by a key of its own: the key of a server's error
   * that a link page focuses. Without it the id is the component's own. A field's `name` is no
   * key, since two forms on one page, or two cards in one form, share one.
   */
  id?: string
  /** `(nepovinné)` after the label. */
  isOptional?: boolean
  /** The asterisk after the label and `required` on the control. */
  isRequired?: boolean
}

export type FieldContext = {
  controlId: string
  /** The error, the hint and a `SharedHint` around the field, as far as there are any. */
  describedBy: string | undefined
  isInvalid: boolean
  isOptional: boolean
  isRequired: boolean
}

/* The design system's `.vdm-field`: the label, the control and its lines 6 px apart. */
const fieldStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '6px',
})

/**
 * The design system's text field: a label, a control, the error and the hint, which the control
 * is named and described by. The ids and the marks are its own and reach the parts by context.
 */
export function Field(handle: Handle<FieldProps, FieldContext>) {
  return () => {
    let { children, error, hint, id, isOptional, isRequired, mix, ...attributes } = handle.props
    let controlId = id ?? `field-${handle.id}`
    let errorId = `${controlId}-error`
    let hintId = `${controlId}-hint`
    let sharedHintId = handle.context.get(SharedHint)?.hintId
    let describedBy = [
      error === undefined ? undefined : errorId,
      hint === undefined ? undefined : hintId,
      sharedHintId,
    ]
      .filter((value) => value !== undefined)
      .join(' ')

    handle.context.set({
      controlId,
      describedBy: describedBy === '' ? undefined : describedBy,
      isInvalid: error !== undefined,
      isOptional: isOptional === true,
      isRequired: isRequired === true,
    })

    return (
      <div {...attributes} data-field="" mix={[fieldStyle, mix]}>
        {children}
        {error === undefined ? null : (
          <span data-field-error="" id={errorId} mix={fieldErrorStyle}>
            {error}
          </span>
        )}
        {hint === undefined ? null : (
          <span data-field-hint="" id={hintId} mix={fieldHintStyle}>
            {hint}
          </span>
        )}
      </div>
    )
  }
}
