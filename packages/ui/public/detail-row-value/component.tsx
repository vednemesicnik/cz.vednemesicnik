import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the value's own. */
export type DetailRowValueProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-detail-row__value`: its lines one under another, 2 px apart. */
const valueStyle = css({ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 })

/** The value of a `DetailRow`, beside or under its label. */
export function DetailRowValue(handle: Handle<DetailRowValueProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[valueStyle, mix]} />
  }
}
