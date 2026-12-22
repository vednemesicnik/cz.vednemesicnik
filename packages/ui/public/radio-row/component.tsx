import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type RadioRowProps = Omit<Props<'input'>, 'children' | 'class' | 'role' | 'type'> & {
  /**
   * The choice's name in words, then its `RadioRowTag` and `RadioRowDetail`. All of it names the
   * radio, so it holds no link.
   */
  children?: RemixNode
}

/*
 * The design system's `.vdm-radio` and `--row`: a framed row whose frame thickens in the primary
 * colour when chosen, 1 px less padding keeping its size. The name's weight stays, so a chosen row
 * never wraps anew. A choice locked while its form waits (`aria-disabled` on the input) keeps a
 * chosen row as it is and greys the rest, without a change of size.
 */
const rowStyle = css({
  alignItems: 'flex-start',
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '10px',
  lineHeight: 1.35,
  minHeight: '48px',
  padding: '11px 14px',
  transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',

  '&:hover': { borderColor: 'var(--border-hover)' },
  '&:has(:checked)': {
    backgroundColor: 'var(--bg-accent)',
    border: '2px solid var(--primary)',
    padding: '10px 13px',
  },
  '&:has(:focus-visible)': { boxShadow: 'var(--focus-shadow)' },
  '&:has([aria-disabled="true"])': { cursor: 'not-allowed' },
  '&:has([aria-disabled="true"]:not(:checked))': {
    backgroundColor: 'var(--bg-disabled)',
    borderColor: 'var(--border)',
    color: 'var(--text-secondary)',
  },
})

/* The design system's `.vdm-radio__input`: the dial, 20 px. The row shows its focus. */
const inputStyle = css({
  appearance: 'none',
  backgroundColor: 'var(--bg-primary)',
  border: '2px solid var(--border-strong)',
  borderRadius: 'var(--radius-full)',
  boxSizing: 'border-box',
  cursor: 'inherit',
  flex: 'none',
  height: '20px',
  margin: 0,
  position: 'relative',
  transition: 'border-color var(--transition-fast)',
  width: '20px',

  '&::before': {
    backgroundColor: 'var(--primary)',
    borderRadius: 'var(--radius-full)',
    content: '""',
    inset: '3px',
    opacity: 0,
    position: 'absolute',
    transition: 'opacity var(--transition-fast)',
  },
  '&:checked': { borderColor: 'var(--primary)' },
  '&:checked::before': { opacity: 1 },
  '&:focus-visible': { borderColor: 'var(--primary)', outline: 'none' },
  '&[aria-disabled="true"]:not(:checked)': { backgroundColor: 'var(--bg-disabled)' },
})

/* The design system's `.vdm-radio__body`: the name, the tag after it or under it where it does not
   fit, and the detail on a line of its own. */
const bodyStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flex: 1,
  flexWrap: 'wrap',
  gap: '2px 10px',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

/**
 * One choice of a `RadioRowGroup`, for people who choose by what stands under its name. Its
 * attributes reach the `<input>`: `name`, `value`, `checked`.
 *
 * Its `value` keys the row: the runtime, updating a page in place, leaves a radio it reuses as it
 * was chosen, so rows paired by their order would hand the choice to whoever took the place.
 */
export function RadioRow(handle: Handle<RadioRowProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <label data-radio-row="" data-rmx-key={attributes.value} mix={rowStyle}>
        <input {...attributes} mix={[inputStyle, mix]} type="radio" />
        <span mix={bodyStyle}>{children}</span>
      </label>
    )
  }
}
