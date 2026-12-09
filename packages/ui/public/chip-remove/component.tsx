import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { IconX } from '../icon-x/component.tsx'

export type ChipRemoveProps = Omit<
  Props<'button'>,
  'aria-label' | 'children' | 'class' | 'type'
> & {
  /** What the cross does, for a screen reader: _Odebrat Eva Králová_. */
  label: string
}

/* The design system's `.vdm-chip__remove`: an 18 px round button in the chip's ink. */
const removeStyle = css({
  alignItems: 'center',
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-full)',
  color: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex',
  flex: 'none',
  height: '18px',
  justifyContent: 'center',
  padding: 0,
  width: '18px',

  '&:hover': { backgroundColor: 'var(--bg-hover)' },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

/** The cross that takes a chip away. Its attributes reach the `<button>`, a `mix` included. */
export function ChipRemove(handle: Handle<ChipRemoveProps>) {
  return () => {
    let { label, mix, ...attributes } = handle.props
    return (
      <button
        {...attributes}
        aria-label={label}
        data-chip-remove=""
        mix={[removeStyle, mix]}
        type="button"
      >
        <IconX size={14} />
      </button>
    )
  }
}
