import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { CHANGE_SLAB } from '../change-slab.ts'

/** Everything an `<li>` takes but a class, since the look is the row's own. */
export type OrderRowProps = Omit<Props<'li'>, 'class'> & {
  /**
   * The anchor an address scrolls the row to. It keys the row too: the runtime, updating a page in
   * place, pairs rows by it.
   */
  id: string
  /** Just changed, on the tint of a change until the next load. */
  isChanged?: boolean
  /** Focus lands on the row where the page arrives after a change of it. */
  isFocused?: boolean
  /** In an `OrderingList`: an `OrderRowLead`, the text and an `OrderRowMoves`. */
  isOrdered?: boolean
}

/* The design system's `.vdm-order__row` with `.vdm-changed`: the text, what the page knows of the
   row and its „⋯“ in one line, the middle one under the text where the list is narrow. */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  boxSizing: 'border-box',
  display: 'grid',
  gap: '4px 16px',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  minHeight: '64px',
  padding: '10px 16px',

  '&:has(> [data-order-row-fact])': { gridTemplateColumns: 'minmax(0, 1fr) 132px auto' },
  '&[data-ordered]': {
    columnGap: '12px',
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    paddingInlineStart: '12px',
    /* A moved row the page scrolls to keeps its neighbour in sight. */
    scrollMarginBlock: '88px',
  },
  '&:first-child': { borderStartEndRadius: 'inherit', borderStartStartRadius: 'inherit' },
  '&:last-child': {
    borderBottom: 0,
    borderEndEndRadius: 'inherit',
    borderEndStartRadius: 'inherit',
  },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
  ...CHANGE_SLAB,
  '@container order-list (width < 480px)': {
    '&:has(> [data-order-row-fact])': { gridTemplateColumns: 'minmax(0, 1fr) auto' },
  },
  /* Under the pointer, which `OrderDrag` keeps its `top` at, on a surface of its own without the
     slab of a change. After that slab's rule, whose `position` it outranks by its place alone. */
  '&[data-lifted]': {
    backgroundColor: 'var(--bg-primary)',
    border: '1px solid var(--border-accent)',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-lg)',
    cursor: 'grabbing',
    insetInline: '-1px',
    position: 'absolute',
    zIndex: 1,
    '&::before': { content: 'none' },
  },
})

/**
 * One item of an `OrderList`: its `OrderRowText`, then an `OrderRowFact` where the page knows
 * something of it, and an `OrderRowEnd` with its menu. Being ordered, it can always take focus, which
 * a drag leaves on it.
 */
export function OrderRow(handle: Handle<OrderRowProps>) {
  return () => {
    let {
      id,
      isChanged = false,
      isFocused = false,
      isOrdered = false,
      mix,
      ...attributes
    } = handle.props
    return (
      <li
        {...attributes}
        autofocus={isFocused ? true : undefined}
        data-changed={isChanged ? '' : undefined}
        data-ordered={isOrdered ? '' : undefined}
        data-rmx-key={id}
        id={id}
        mix={[rowStyle, mix]}
        tabIndex={isFocused || isOrdered ? -1 : undefined}
      />
    )
  }
}
