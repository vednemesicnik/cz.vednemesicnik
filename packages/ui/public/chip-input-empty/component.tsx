import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ChipInputEmptyProps = Omit<Props<'li'>, 'class' | 'role'>

/* The design system's `.vdm-listbox__empty`. */
const emptyStyle = css({ color: 'var(--text-tertiary)', padding: '9px 12px' })

/** The line of a `ChipInputListbox` that found nothing; not an option. */
export function ChipInputEmpty(handle: Handle<ChipInputEmptyProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <li {...attributes} data-chip-input-empty="" mix={[emptyStyle, mix]} role="presentation" />
    )
  }
}
