import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<dd>` takes but a class, since the look is the value's own. */
export type DetailRowValueProps = Omit<Props<'dd'>, 'class'>

/* The design system's `.vdm-detail-row__value`: its lines one under another, 2 px apart. */
const valueStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  margin: 0,
  minWidth: 0,
  overflowWrap: 'anywhere',
})

/** The value of a `DetailRow`, beside or under its label, with its `DetailRowText`s under it. */
export function DetailRowValue(handle: Handle<DetailRowValueProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <dd {...attributes} mix={[valueStyle, mix]} />
  }
}
