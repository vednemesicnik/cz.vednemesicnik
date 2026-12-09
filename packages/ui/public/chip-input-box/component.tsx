import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ChipInputBoxProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-chipinput`: the chips and the text box wrap inside one frame, which
   shows the focus of the box. */
const boxStyle = css({
  alignItems: 'center',
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '6px',
  padding: '6px',
  transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',

  '&:hover': { borderColor: 'var(--border-hover)' },
  '&:has([aria-invalid="true"])': { borderColor: 'var(--error)' },
  '&:focus-within': { borderColor: 'var(--border-accent)', boxShadow: 'var(--focus-shadow)' },
})

/** The frame of a `ChipInput`: its chips, then `ChipInputText`. */
export function ChipInputBox(handle: Handle<ChipInputBoxProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-chip-input-box="" mix={[boxStyle, mix]} />
  }
}
