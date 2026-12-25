import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type FieldGroupProps = Omit<Props<'fieldset'>, 'aria-describedby' | 'children' | 'class'> & {
  /** `FieldGroupLegend` first, then the fields or the choices. */
  children?: RemixNode
  /** Why the group was refused, under the hint. */
  error?: RemixNode
  /** The line under the legend. */
  hint?: RemixNode
  /** `(nepovinné)` after the legend. */
  isOptional?: boolean
  /** The asterisk after the legend. */
  isRequired?: boolean
}

export type FieldGroupContext = {
  error: RemixNode
  errorId: string
  hint: RemixNode | undefined
  hintId: string
  isOptional: boolean
  isRequired: boolean
}

/* The design system's `.vdm-fieldgroup`: a fieldset without the browser's frame. Focused, it
   draws the ring on its legend, since the group may be taller than the window (`34b`). */
const groupStyle = css({
  border: 0,
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '8px',
  margin: 0,
  minWidth: 0,
  padding: 0,

  '&:focus-visible': { outline: 'none' },
})

/**
 * The design system's `FieldGroup`: a `fieldset` named by `FieldGroupLegend` and described by its
 * hint and error, which stand under the legend. Its attributes reach the `<fieldset>`: an `id`
 * and `tabIndex={-1}` where a page focuses the group on its error.
 */
export function FieldGroup(handle: Handle<FieldGroupProps, FieldGroupContext>) {
  let notesId = `field-group-${handle.id}`

  return () => {
    let { children, error, hint, isOptional, isRequired, mix, ...attributes } = handle.props
    let errorId = `${notesId}-error`
    let hintId = `${notesId}-hint`
    let describedBy = [
      hint === undefined ? undefined : hintId,
      error === undefined ? undefined : errorId,
    ]
      .filter((value) => value !== undefined)
      .join(' ')

    handle.context.set({
      error,
      errorId,
      hint,
      hintId,
      isOptional: isOptional === true,
      isRequired: isRequired === true,
    })

    return (
      <fieldset
        {...attributes}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        data-field-group=""
        mix={[groupStyle, mix]}
      >
        {children}
      </fieldset>
    )
  }
}
