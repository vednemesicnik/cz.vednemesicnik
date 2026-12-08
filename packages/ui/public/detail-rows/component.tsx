import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the rows' own. */
export type DetailRowsProps = Omit<Props<'div'>, 'class'>

/* As the design system's `.vdm-detail`, whose width its rows' 480 px break reads. */
const rowsStyle = css({ containerType: 'inline-size', minWidth: 0 })

/**
 * The rows of a detail, `DetailRow`s one under another: the container whose width decides
 * whether a row's name stands beside its value or above it.
 */
export function DetailRows(handle: Handle<DetailRowsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-detail-rows="" mix={[rowsStyle, mix]} />
  }
}
