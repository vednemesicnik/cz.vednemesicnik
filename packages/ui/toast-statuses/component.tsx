import type { Handle, RemixNode } from 'remix/component'

import { toastStackStyle } from '../public/toast-stack.ts'

/**
 * The `status` region of a `ToastStack`: the confirmations, announced politely. It stays on the
 * page with nothing in it, so a toast put into it later is announced too.
 */
export function ToastStatuses(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div mix={toastStackStyle} role="status">
      {handle.props.children}
    </div>
  )
}
