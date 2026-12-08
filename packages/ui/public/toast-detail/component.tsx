import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ToastDetailProps = {
  children?: RemixNode
}

/* The message's colour and size, so it keeps the toast's contrast (tlb36tk0). */
const detailStyle = css({ display: 'block', fontVariantNumeric: 'tabular-nums' })

/**
 * The line under a toast's message, inside `ToastText`: who and when, in the shape of a tag's
 * line, when somebody else got there first (`12l`), or the addresses an e-mail went to or did not
 * (`12y`).
 */
export function ToastDetail(handle: Handle<ToastDetailProps>) {
  return () => <span mix={detailStyle}>{handle.props.children}</span>
}
