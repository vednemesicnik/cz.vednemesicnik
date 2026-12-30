import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowsColumnsProps = Omit<Props<'div'>, 'aria-hidden' | 'class'>

/* The design system's `.vdm-repeat__columns`. */
const columnsStyle = css({
  alignItems: 'start',
  color: 'var(--text-secondary)',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 'var(--font-weight-medium)',
  gridColumn: '1 / -1',
  gridTemplateColumns: 'subgrid',
  paddingBottom: '6px',
  /* Each field carries its name instead (`RepeatedRowName`). */
  '@container repeated-rows (width < 635px)': {
    '[data-repeated-rows][data-named] &': { display: 'none' },
  },
})

/**
 * The names of the columns, once above the first row: a `<span>` for each field and a
 * `RepeatedRowFact` for what stands beside them. Hidden from a screen reader, which hears the
 * column and the row in the name of every field (_Den 2. termínu_).
 */
export function RepeatedRowsColumns(handle: Handle<RepeatedRowsColumnsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        aria-hidden="true"
        data-repeated-rows-columns=""
        mix={[columnsStyle, mix]}
      />
    )
  }
}
