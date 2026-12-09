import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { ChipInput } from '../chip-input/component.tsx'

export type ChipInputOptionProps = Omit<
  Props<'li'>,
  'aria-selected' | 'children' | 'class' | 'id' | 'role'
> & {
  children?: RemixNode
  /** Its place among the options, which the root's `activeIndex` names. */
  index: number
  /** The last option, which invites what was typed rather than something found (`12b`). */
  isCreate?: boolean
}

/* The design system's `.vdm-listbox__option`, `--active` and `--create`. */
const optionStyle = css({
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  overflowWrap: 'anywhere',
  padding: '9px 12px',

  '&:hover, &[aria-selected="true"]': { backgroundColor: 'var(--bg-tertiary)' },
  '&[data-create]': { color: 'var(--link-strong)' },
})

/** One suggestion of a `ChipInput`. Its attributes reach the `<li>`, a `mix` included. */
export function ChipInputOption(handle: Handle<ChipInputOptionProps>) {
  return () => {
    let { activeIndex, optionId } = handle.context.get(ChipInput)
    let { children, index, isCreate, mix, ...attributes } = handle.props
    return (
      <li
        {...attributes}
        aria-selected={activeIndex === index ? 'true' : 'false'}
        data-chip-input-option=""
        data-create={isCreate === true ? '' : undefined}
        id={optionId(index)}
        mix={[optionStyle, mix]}
        role="option"
      >
        {children}
      </li>
    )
  }
}
