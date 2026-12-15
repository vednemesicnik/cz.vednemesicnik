import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type FieldRowEndProps = Omit<Props<'div'>, 'class'>

/* The second track is the control's. */
const endStyle = css({ alignSelf: 'end', gridColumn: 2, gridRow: 2 })

/** The submit of a `FieldRow`. */
export function FieldRowEnd(handle: Handle<FieldRowEndProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[endStyle, mix]} />
  }
}
