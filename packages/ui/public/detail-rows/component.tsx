import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<dl>` takes but a class, since the look is the rows' own. */
export type DetailRowsProps = Omit<Props<'dl'>, 'class'>

/* The design system's `.vdm-detail-rows`, whose width its rows' 480 px break reads. The line over the
   first row makes one row alone read as a row. */
const rowsStyle = css({
  borderTop: '1px solid var(--border)',
  containerType: 'inline-size',
  margin: 0,
  minWidth: 0,
})

/**
 * Labels and their values, a `DetailRow` each: the container whose width decides whether a label
 * stands beside its value or above it. A `Callout` about a value stands under the list.
 */
export function DetailRows(handle: Handle<DetailRowsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <dl {...attributes} data-detail-rows="" mix={[rowsStyle, mix]} />
  }
}
