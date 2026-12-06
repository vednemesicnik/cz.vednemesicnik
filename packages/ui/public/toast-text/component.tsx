import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ToastTextProps = {
  /** The message, and `ToastDetail` under it where the toast has one. */
  children?: RemixNode
}

const textStyle = css({ minWidth: 0, textWrap: 'pretty' })

/** The message of a `Toast`, which wraps beside its action and close button. */
export function ToastText(handle: Handle<ToastTextProps>) {
  return () => <span mix={textStyle}>{handle.props.children}</span>
}
