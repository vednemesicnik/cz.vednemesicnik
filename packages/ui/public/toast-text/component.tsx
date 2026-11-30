import type { Handle, RemixNode } from 'remix/component'

export type ToastTextProps = {
  /** The message, and `ToastDetail` under it where the toast has one. */
  children?: RemixNode
}

/** The message of a `Toast`, which wraps beside its action and close button. */
export function ToastText(handle: Handle<ToastTextProps>) {
  return () => <span class="vdm-toast__text">{handle.props.children}</span>
}
