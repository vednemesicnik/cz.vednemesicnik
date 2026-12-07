import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DialogTextProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-dialog__text`. */
const textStyle = css({ margin: 0, textWrap: 'pretty' })

/**
 * A paragraph of a `DialogBody`. Its attributes reach the `<p>` as they are, a `mix` included.
 */
export function DialogText(handle: Handle<DialogTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-dialog-text="" mix={[textStyle, mix]} />
  }
}
