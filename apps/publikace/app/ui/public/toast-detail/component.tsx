import type { Handle, RemixNode } from 'remix/component'

export type ToastDetailProps = {
  children?: RemixNode
}

/**
 * The line under a toast's message, inside `ToastText`: who and when, in the shape of a tag's
 * line, when somebody else got there first (`12l`), or the addresses an e-mail went to or did not
 * (`12y`).
 */
export function ToastDetail(handle: Handle<ToastDetailProps>) {
  return () => <span class="vdm-toast__detail">{handle.props.children}</span>
}
