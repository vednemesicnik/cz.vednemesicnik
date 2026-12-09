import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is its own. */
export type AccessEndProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-access__end`: centred on the row, never wrapping. */
const endStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  flex: 'none',
  gap: '6px',
})

/** The row's one action or tag, on its right. */
export function AccessEnd(handle: Handle<AccessEndProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[endStyle, mix]} />
  }
}
