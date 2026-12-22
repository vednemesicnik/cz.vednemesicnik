import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type CheckProps = Omit<
  Props<'input'>,
  'aria-describedby' | 'children' | 'class' | 'role' | 'type'
> & {
  /** The words beside the box, which name it. */
  children?: RemixNode
  /** The quieter line under the words, which describes the box. */
  hint?: RemixNode
  /** One of a list of boxes: on a phone a row as wide as the list and tall enough for a finger. */
  isRow?: boolean
}

/* The design system's `.vdm-check`: the box beside its words, aligned to their first line. */
const checkStyle = css({
  alignItems: 'flex-start',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-regular)',
  gap: '8px',
  lineHeight: 1.4,
  width: 'fit-content',

  '&:has(:disabled)': { color: 'var(--text-tertiary)', cursor: 'not-allowed' },
  '&:has([aria-disabled="true"])': { color: 'var(--text-secondary)', cursor: 'not-allowed' },

  '@media (max-width: 767.98px)': {
    '&[data-row]': {
      alignItems: 'center',
      boxSizing: 'border-box',
      minHeight: '44px',
      width: '100%',
    },
  },
})

/* `.vdm-check__input`. */
const inputStyle = css({
  accentColor: 'var(--primary)',
  cursor: 'inherit',
  flex: 'none',
  height: '16px',
  margin: '2px 0 0',
  width: '16px',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '&:disabled': { cursor: 'not-allowed' },

  '@media (max-width: 767.98px)': { '[data-row] > &': { margin: 0 } },
})

/* `.vdm-check__text`. */
const textStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  textWrap: 'pretty',
})

/* `.vdm-check__hint`. */
const hintStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/**
 * The design system's checkbox: the box, its words and the hint under them, which describes it.
 * Its attributes reach the `<input>`: `name`, `value`, `checked`, a `mix`.
 */
export function Check(handle: Handle<CheckProps>) {
  let hintId = `check-${handle.id}-hint`

  return () => {
    let { children, hint, isRow = false, mix, ...attributes } = handle.props
    return (
      <label data-check="" data-row={isRow ? '' : undefined} mix={checkStyle}>
        <input
          {...attributes}
          aria-describedby={hint === undefined ? undefined : hintId}
          mix={[inputStyle, mix]}
          type="checkbox"
        />
        <span mix={textStyle}>
          <span>{children}</span>
          {hint === undefined ? null : (
            <span data-check-hint="" id={hintId} mix={hintStyle}>
              {hint}
            </span>
          )}
        </span>
      </label>
    )
  }
}
