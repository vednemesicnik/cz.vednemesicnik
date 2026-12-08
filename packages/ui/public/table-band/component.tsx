import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type TableBandProps = {
  children?: RemixNode
  /** The table's last row: no hairline under it. */
  isLast?: boolean
  /** The open row's detail, on the tint the row shares (`12b`). */
  isSelected?: boolean
}

/*
 * The design system's `.vdm-table__band`, `--selected` and `--last`. Below 1024 px the band spans
 * both tracks of the table scrolled sideways, so its hairline reaches the last column, while its
 * content keeps the first track and scrolls with the table, so its text never needs a sideways
 * scroll to be read (hl2qgic4).
 */
const bandStyle = css({
  borderBottom: '1px solid var(--border)',
  padding: '0 20px 16px',

  '&[data-selected]': {
    backgroundColor: 'var(--bg-secondary)',
    paddingBottom: '20px',
    paddingTop: '16px',
  },
  '&[data-last]': { borderBottom: 0 },
  '@media (width < 1024px)': {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    paddingRight: 0,

    '[data-table] > &': { gridColumn: '1 / -1' },
  },
})

/* The band's right inset is a margin on its cell, not padding on the band: a subgrid's padding
   would widen the second track and make a table that fits scroll by 20 px. */
const cellStyle = css({
  '@media (width < 1024px)': { gridColumn: 1, marginRight: '20px', minWidth: 0 },
})

/**
 * The design system's `TableBand`: one cell across the table under a row, for the row's open
 * detail or a notice about it, with the row's hairline under it. A direct child of `Table`.
 */
export function TableBand(handle: Handle<TableBandProps>) {
  return () => {
    let { children, isLast = false, isSelected = false } = handle.props
    return (
      <div
        data-last={isLast ? '' : undefined}
        data-selected={isSelected ? '' : undefined}
        data-table-band=""
        mix={bandStyle}
        role="row"
      >
        <div mix={cellStyle} role="cell">
          {children}
        </div>
      </div>
    )
  }
}
