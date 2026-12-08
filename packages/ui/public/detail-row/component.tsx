import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the row's own. */
export type DetailRowProps = Omit<Props<'div'>, 'class'>

/*
 * The design system's `.vdm-detail-row` (`AdminDetailRow`): the name, the value and the actions
 * on one grid, under a hairline. Narrower than 480 px of its `DetailRows`, the name stands above.
 */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  columnGap: '12px',
  display: 'grid',
  fontSize: 'var(--font-size-sm)',
  gridTemplateColumns: 'var(--detail-label-width) minmax(0, 1fr) auto',
  lineHeight: 1.5,
  padding: '12px 0',
  rowGap: '4px',

  '@container (width < 480px)': { gridTemplateColumns: 'minmax(0, 1fr) auto' },
})

/** One row of a detail: a `DetailRowLabel`, a `DetailRowValue` and `DetailRowActions`. */
export function DetailRow(handle: Handle<DetailRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-detail-row="" mix={[rowStyle, mix]} />
  }
}
