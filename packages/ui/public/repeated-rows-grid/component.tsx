import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowsGridProps = Omit<Props<'div'>, 'class' | 'style'> & {
  /** The tracks of a row, without the one for its cross: `176px 128px minmax(0, 1fr)`. */
  columns: string
  /** The same where the list is narrow and a `RepeatedRowFact` stands under the fields. */
  narrowColumns: string
}

/* The design system's `.vdm-repeat__rows`. The track of the cross is always there, so the fields
   stand still when the only row has none. */
const gridStyle = css({
  columnGap: '8px',
  display: 'grid',
  gridTemplateColumns: 'var(--repeated-rows-columns) 44px',
  minWidth: 0,
  '@container repeated-rows (width < 635px)': {
    gridTemplateColumns: 'var(--repeated-rows-columns-narrow) 44px',
  },
})

/** The tracks every row of `RepeatedRows` shares: `RepeatedRowsColumns`, then each `RepeatedRow`. */
export function RepeatedRowsGrid(handle: Handle<RepeatedRowsGridProps>) {
  return () => {
    let { columns, mix, narrowColumns, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        data-repeated-rows-grid=""
        mix={[gridStyle, mix]}
        style={{
          '--repeated-rows-columns': columns,
          '--repeated-rows-columns-narrow': narrowColumns,
        }}
      />
    )
  }
}
