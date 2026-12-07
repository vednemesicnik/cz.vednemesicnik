import type { Handle, RemixNode } from 'remix/component'

import { TOAST_STACK_ATTRIBUTE, toastStackStyle } from '../public/toast-stack.ts'

/**
 * The column that holds every toast of the page: `ToastAlerts` and then `ToastStatuses`, two
 * sibling regions rather than one inside the other, which a screen reader may read twice. Each
 * region is a column of its own, so two toasts stand 8 px apart whichever regions they are in, and
 * an empty region takes its gap back (`32e`). Where the column stands is the page's to decide.
 */
export function ToastStack(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div mix={toastStackStyle} {...{ [TOAST_STACK_ATTRIBUTE]: '' }}>
      {handle.props.children}
    </div>
  )
}
