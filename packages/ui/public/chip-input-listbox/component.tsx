import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { ChipInput } from '../chip-input/component.tsx'

export type ChipInputListboxProps = Omit<Props<'ul'>, 'class' | 'hidden' | 'id' | 'role'>

/* The design system's `.vdm-listbox`, hung under the frame out of flow, so opening it moves
   nothing on the page. */
const listboxStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  insetInline: 0,
  listStyle: 'none',
  margin: '4px 0 0',
  maxHeight: '320px',
  overflowY: 'auto',
  padding: '6px',
  position: 'absolute',
  top: '100%',
  zIndex: 10,

  '&[hidden]': { display: 'none' },
})

/** The suggestions of a `ChipInput`, shown while the root says so. */
export function ChipInputListbox(handle: Handle<ChipInputListboxProps>) {
  return () => {
    let { isOpen, listboxId } = handle.context.get(ChipInput)
    let { mix, ...attributes } = handle.props
    return (
      <ul
        {...attributes}
        data-chip-input-listbox=""
        hidden={!isOpen}
        id={listboxId}
        mix={[listboxStyle, mix]}
        role="listbox"
      />
    )
  }
}
