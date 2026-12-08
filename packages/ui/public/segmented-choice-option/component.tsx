import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type SegmentedChoiceOptionProps = Omit<
  Props<'input'>,
  'children' | 'class' | 'role' | 'type'
> & {
  /** The words on the option, which name the choice. */
  children?: RemixNode
}

/* The design system's `.vdm-seg__opt`: the chosen option on a plate with a hairline. */
const optionStyle = css({
  alignItems: 'center',
  border: '1px solid transparent',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'inline-flex',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-medium)',
  minHeight: '30px',
  padding: '4px 12px',
  position: 'relative',
  whiteSpace: 'nowrap',

  '&:hover': { color: 'var(--text-primary)' },
  '&:has(input:checked)': {
    backgroundColor: 'var(--bg-primary)',
    borderColor: 'var(--border)',
    boxShadow: 'var(--shadow-xs)',
    color: 'var(--text-primary)',
  },
  '&:has(input:focus-visible)': { boxShadow: 'var(--focus-shadow)' },
})

/* The radio itself is out of sight; the option shows the choice and its focus. */
const inputStyle = css({
  height: 0,
  opacity: 0,
  pointerEvents: 'none',
  position: 'absolute',
  width: 0,
})

/**
 * One option of a `SegmentedChoice`: a radio named by the words beside it. Its attributes reach
 * the `<input>`: `name`, `value`, `checked`.
 */
export function SegmentedChoiceOption(handle: Handle<SegmentedChoiceOptionProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <label data-segmented-choice-option="" mix={optionStyle}>
        <input {...attributes} mix={[inputStyle, mix]} type="radio" /> {children}
      </label>
    )
  }
}
