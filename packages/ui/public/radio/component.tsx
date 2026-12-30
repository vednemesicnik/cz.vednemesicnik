import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { RADIO_DIAL_LOOK } from '../radio-dial-look.ts'

export type RadioProps = Omit<Props<'input'>, 'children' | 'class' | 'role' | 'type'> & {
  /** The choice in a word or two; it names the radio. */
  children?: RemixNode
}

/* The design system's `.vdm-radio`. A choice locked while its form waits (`aria-disabled` on the
   input) greys unless it is the chosen one. */
const labelStyle = css({
  alignItems: 'center',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-medium)',
  gap: '10px',
  width: 'fit-content',

  '&:has([aria-disabled="true"])': { cursor: 'not-allowed' },
  '&:has([aria-disabled="true"]:not(:checked))': { color: 'var(--text-secondary)' },
})

const inputStyle = css({
  ...RADIO_DIAL_LOOK,
  '&:focus-visible': {
    borderColor: 'var(--primary)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * One choice of a `RadioGroup`: the dial and its name, with no frame. Its attributes reach the
 * `<input>`: `name`, `value`, `checked`. A choice that needs a sentence under its name is a
 * `RadioRow`.
 *
 * Its `value` keys it, as a `RadioRow`'s does: the runtime leaves a radio it reuses as it was chosen.
 */
export function Radio(handle: Handle<RadioProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <label data-radio="" data-rmx-key={attributes.value} mix={labelStyle}>
        <input {...attributes} mix={[inputStyle, mix]} type="radio" />
        {children}
      </label>
    )
  }
}
