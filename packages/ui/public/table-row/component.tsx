import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { CHANGE_SLAB } from '../change-slab.ts'

export type TableRowProps = {
  children?: RemixNode
  /** The grid every row of one table shares, head row included. */
  columns: string
  /** Just changed, on the tint of a change until the next load (`12u`, as `12e`). */
  isChanged?: boolean
  isHead?: boolean
  isLast?: boolean
  /** A row that is out of play, in tertiary ink: a closed issue. */
  isMuted?: boolean
  /** The row whose detail stands open under it, on the tint the detail shares (`12b`). */
  isSelected?: boolean
  /** The anchor an address scrolls the row to. */
  id?: string
}

/*
 * The design system's `.vdm-row`, its head, muted, selected and last rows, and `.vdm-changed`,
 * whose slab lies over the selected row's fill. The slab is as wide as the row, whose own 8 px keep
 * the text off its edge, so nothing sticks out of a table scrolled sideways. From 1024 px the head
 * row sticks to the window (one scroll, 5r4m681k); below it the table scrolls sideways and the row
 * spans both of its tracks, so the hairline and a tint reach the last column (`Table`). In a framed
 * table, which fits the window, the rows stand 16 px from the frame, the slab 4 px, and the tinted
 * head does not stick.
 */
const rowStyle = css({
  '--changed-inset': '4px 0',
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  color: 'var(--text-primary)',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '12px',
  padding: '14px 8px',

  '&[data-head]': {
    color: 'var(--text-tertiary)',
    fontSize: 'var(--font-size-xs)',
    padding: '0 8px 10px',
  },
  '@media (width >= 1024px)': {
    '[data-table] > &[data-head]': {
      backgroundColor: 'var(--bg-primary)',
      paddingTop: '10px',
      position: 'sticky',
      top: 0,
      zIndex: 1,
    },
    /* Scrolled to, a row stands clear of the sticky head, one line high. */
    '[data-table] > &:not([data-head])': { scrollMarginTop: '40px' },
  },
  '@media (width < 1024px)': {
    '[data-table] > &': { gridColumn: '1 / -1' },
  },
  '[data-table][data-framed] > &': { '--changed-inset': '4px', paddingInline: '16px' },
  '[data-table][data-framed] > &[data-head]': {
    backgroundColor: 'var(--bg-secondary)',
    borderRadius: 'calc(var(--radius-lg) - 1px) calc(var(--radius-lg) - 1px) 0 0',
    paddingBlock: '10px',
    position: 'static',
  },
  '&[data-selected]': { backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)' },
  '&[data-muted]': { color: 'var(--text-tertiary)' },
  '&[data-last]': { borderBottom: 0 },
  ...CHANGE_SLAB,
})

/** The design system's `TableRow`: one row of a `Table`, its cells on a shared grid. */
export function TableRow(handle: Handle<TableRowProps>) {
  return () => {
    let {
      children,
      columns,
      id,
      isChanged = false,
      isHead = false,
      isLast = false,
      isMuted = false,
      isSelected = false,
    } = handle.props
    return (
      <div
        data-changed={isChanged ? '' : undefined}
        data-head={isHead ? '' : undefined}
        data-last={isLast ? '' : undefined}
        data-muted={isMuted ? '' : undefined}
        data-selected={isSelected ? '' : undefined}
        id={id}
        mix={rowStyle}
        role="row"
        style={{ gridTemplateColumns: columns }}
      >
        {children}
      </div>
    )
  }
}
