import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is its own. */
export type AccessTextProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-access__text`: nothing is shortened, a long name or address wraps. */
const textStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

/** The words of an `AccessWho`: an `AccessName` over an `AccessMeta`. */
export function AccessText(handle: Handle<AccessTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[textStyle, mix]} />
  }
}
