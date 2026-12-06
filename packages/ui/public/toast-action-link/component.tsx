import type { Handle, RemixNode } from 'remix/component'

import { toastActionStyle } from '../toast-action-style.ts'
import { TOAST_ACTION_ATTRIBUTE } from '../toast-attributes.ts'

export type ToastActionLinkProps = {
  children?: RemixNode
  href: string
}

/**
 * A `Toast`'s action that only opens a page, such as _Otevřít stránku_ (`32c`): a link drawn as
 * the toast's action button. An action that writes is `ToastActionForm`.
 */
export function ToastActionLink(handle: Handle<ToastActionLinkProps>) {
  return () => (
    <a href={handle.props.href} mix={toastActionStyle} {...{ [TOAST_ACTION_ATTRIBUTE]: '' }}>
      {handle.props.children}
    </a>
  )
}
