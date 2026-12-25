import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-repeat__row`. How tall and wide an input is in it stands in
   `field-control-style.ts`. */
const rowStyle = css({
  alignItems: 'start',
  borderTop: '1px solid var(--border)',
  display: 'grid',
  gridColumn: '1 / -1',
  gridTemplateColumns: 'subgrid',
  paddingBlock: '6px',
  rowGap: '8px',
  '& > *': { minWidth: 0 },
  '@container repeated-rows (width < 635px)': { paddingBlock: '14px' },
})

/**
 * One item of `RepeatedRows`: a `Field` for each of its fields, a `RepeatedRowFact`, a
 * `RepeatedRowMore` when there is more to say, and a `RepeatedRowRemove`, which the only row that
 * has to stay goes without. An error stands under its own field and the row grows.
 */
export function RepeatedRow(handle: Handle<RepeatedRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-repeated-row="" mix={[rowStyle, mix]} />
  }
}
