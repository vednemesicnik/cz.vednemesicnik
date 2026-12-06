import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { toastActionStyle } from '../public/toast-action-style.ts'
import { TOAST_ACTION_ATTRIBUTE } from '../public/toast-attributes.ts'

export type ToastActionFormProps = {
  /** Where the action posts. */
  action: string
  /** The button's label. */
  children?: RemixNode
}

/* The stack lets clicks through to the page; a toast with an action takes them back
   (`Toast`). `contents` keeps the button a flex item of the toast, as the design system
   lays it out. */
const formStyle = css({ display: 'contents', pointerEvents: 'auto' })

/**
 * A `Toast`'s action that writes, such as _Vrátit_ after _Je to souhlas_ (`13b`): a form posting
 * to `action`, so it works with no script, as the same button on the card does. An action that
 * only opens a page is `ToastActionLink`.
 */
export function ToastActionForm(handle: Handle<ToastActionFormProps>) {
  return () => (
    <form action={handle.props.action} method="post" mix={formStyle}>
      <CsrfField />
      <button mix={toastActionStyle} type="submit" {...{ [TOAST_ACTION_ATTRIBUTE]: '' }}>
        {handle.props.children}
      </button>
    </form>
  )
}
