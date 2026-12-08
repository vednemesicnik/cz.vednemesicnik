import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type TableProps = {
  children?: RemixNode
  /** The table's name for a screen reader: _Vydání_, _Články_. */
  label: string
}

/*
 * The design system's `.vdm-table`. One scroll: the table never scrolls down on its own, and from
 * 1024 px its head row sticks to the window (`TableRow`). Below that it scrolls sideways as one
 * table: the first track is the visible width, the second takes what the rows' column minimums
 * need beyond it, and every row and band spans both (in their own styles), so a hairline or a
 * tint reaches the last column at any scroll. Positioned there, so that an absolute
 * `.vdm-sr-only` in a cell (the _Akce_ header, a button's hidden name) stays inside the scroller
 * instead of widening the whole page.
 */
const tableStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,

  '@media (width >= 1024px)': { overflow: 'visible' },
  '@media (width < 1024px)': {
    display: 'grid',
    gridTemplateColumns: '100% auto',
    overflowX: 'auto',
    overflowY: 'hidden',
    position: 'relative',
  },
})

/**
 * The design system's `Table`: a named table of `TableRow`s, the head row first, with a
 * `TableBand` under a row where one belongs. Rows and bands are its direct children, since what
 * the table sets on them stands in their styles under `[data-table] > &`.
 */
export function Table(handle: Handle<TableProps>) {
  return () => (
    <div aria-label={handle.props.label} data-table="" mix={tableStyle} role="table">
      {handle.props.children}
    </div>
  )
}
