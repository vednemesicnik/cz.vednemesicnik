import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { FieldError } from '../field-error/component.tsx'
import { fieldHintStyle } from '../field-note-style.ts'
import { SharedHint } from '../shared-hint/component.tsx'

export type FieldProps = Omit<Props<'div'>, 'children' | 'class' | 'id'> & {
  /** `FieldLabel`, then the control: `FieldInput` or `FieldTextarea`. */
  children?: RemixNode
  /** The id of something else on the page that describes the control too, read after its hint. */
  describedBy?: string
  /** Why the value was refused, under the control and before the hint. */
  error?: RemixNode
  /** The line under the control, after the error; it stays with an error. */
  hint?: RemixNode
  /**
   * The control's id, where the page reaches it by a key of its own: the key of a server's error
   * that a link page focuses. Without it the id is the component's own. A field's `name` is no
   * key, since two forms on one page, or two cards in one form, share one. It also keeps what a
   * person typed with this field, so two inputs that a message can appear above need one each.
   */
  id?: string
  /**
   * The error is the server's last answer and steps aside while the page says a send got no
   * answer. An error the browser found itself stays.
   */
  isErrorReplacedByNoAnswer?: boolean
  /** `(nepovinné)` after the label. */
  isOptional?: boolean
  /** The asterisk after the label and `required` on the control. */
  isRequired?: boolean
}

export type FieldContext = {
  controlId: string
  /** The error, the hint, a `SharedHint` around the field and the caller's own, as far as there
      are any. */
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

  /* The field's lines are the row's tracks (subgrid), one each for the label, the control, the
     error when there is one and the hint. The row's gap is the field's own 6 px: a subgrid with
     another gap pads its tracks, and the submit would sit lower than the control. */
  '[data-field-row] > &': {
    display: 'grid',
    gridRow: 'span 3',
    gridTemplateRows: 'subgrid',
    '&:has([data-field-error])': { gridRow: 'span 4' },
  },
})

/**
 * The design system's text field: a label, a control, the error and the hint, which the control
 * is named and described by. The ids and the marks are its own and reach the parts by context.
 */
export function Field(handle: Handle<FieldProps, FieldContext>) {
  return () => {
    let {
      children,
      describedBy: ownDescription,
      error,
      hint,
      id,
      isErrorReplacedByNoAnswer,
      isOptional,
      isRequired,
      mix,
      ...attributes
    } = handle.props
    let controlId = id ?? `field-${handle.id}`
    let errorId = `${controlId}-error`
    let hintId = `${controlId}-hint`
    let sharedHintId = handle.context.get(SharedHint)?.hintId
    let describedBy = [
      error === undefined ? undefined : errorId,
      hint === undefined ? undefined : hintId,
      sharedHintId,
      ownDescription,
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

    /* The runtime updates a page in place and pairs siblings without `data-rmx-key` by their order,
       leaving what was typed in the input it reuses: a `Callout` that appears above two fields
       would move the second one's value into the first. The component's own id is no key, since it
       counts the components before it and the same message moves it. */
    return (
      <div data-rmx-key={id} {...attributes} data-field="" mix={[fieldStyle, mix]}>
        {children}
        {error === undefined ? null : (
          <FieldError id={errorId} isReplacedByNoAnswer={isErrorReplacedByNoAnswer}>
            {error}
          </FieldError>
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
