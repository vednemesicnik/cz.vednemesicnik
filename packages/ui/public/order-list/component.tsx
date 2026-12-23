import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<ol>` takes but a class, since the look is the list's own. */
export type OrderListProps = Omit<Props<'ol'>, 'aria-label' | 'class'> & {
  /** What the list holds, for a screen reader. */
  label: string
}

/* The design system's `.vdm-order`: a framed list, the container whose width its rows read. */
const listStyle = css({
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  container: 'order-list / inline-size',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.45,
  listStyle: 'none',
  margin: 0,
  padding: 0,
  position: 'relative',

  /* While `OrderDrag` drags a row, and the place it lands at, which the island puts in. */
  '&[data-dragging]': { cursor: 'grabbing', userSelect: 'none', WebkitUserSelect: 'none' },
  '& > [data-order-slot]': {
    backgroundColor: 'var(--bg-accent)',
    borderRadius: 'var(--radius-md)',
    boxSizing: 'border-box',
    minHeight: '64px',
    outline: '1px dashed var(--border-accent)',
    outlineOffset: '-5px',
  },
})

/**
 * The design system's `OrderList`: a short list whose order somebody decides, such as roles or
 * links, one `OrderRow` for each. `OrderingList` is the same list being ordered.
 */
export function OrderList(handle: Handle<OrderListProps>) {
  return () => {
    let { label, mix, ...attributes } = handle.props
    return <ol {...attributes} aria-label={label} mix={[listStyle, mix]} />
  }
}
