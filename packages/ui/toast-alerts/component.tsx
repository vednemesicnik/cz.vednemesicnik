import type { Handle, RemixNode } from 'remix/component'

import { toastStackStyle } from '../public/toast-stack.ts'

/**
 * The `alert` region of a `ToastStack`: the errors, announced at once. It stays on the page with
 * nothing in it, so a toast the browser puts into it later is announced too.
 */
export function ToastAlerts(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div mix={toastStackStyle} role="alert">
      {handle.props.children}
    </div>
  )
}
