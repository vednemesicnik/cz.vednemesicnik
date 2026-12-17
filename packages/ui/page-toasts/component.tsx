import type { Handle } from 'remix/component'

import { Toast, type ToastTone } from '../public/toast/component.tsx'
import { ToastAlerts } from '../public/toast-alerts/component.tsx'
import { ToastClose } from '../public/toast-close/component.tsx'
import { ToastDetail } from '../public/toast-detail/component.tsx'
import { ToastSlot } from '../public/toast-slot/component.tsx'
import { ToastStack } from '../public/toast-stack/component.tsx'
import { ToastStatuses } from '../public/toast-statuses/component.tsx'
import { ToastText } from '../public/toast-text/component.tsx'
import { ToastActionForm } from '../toast-action-form/component.tsx'

/**
 * What a toast offers to undo or redo, such as _Vrátit_ after a removal: a form posting to
 * `action`, so it works with no script.
 */
export type PageToastAction = { action: string; label: string }

/** The one-line report the previous request left for this page, as the server kit flashes it. */
export type PageToastContent = {
  action?: PageToastAction
  /** A second, quieter line, as how many people an e-mail went to. */
  detail?: string
  message: string
  tone: ToastTone
}

export type PageToastsProps = {
  /** The tallest toast the app draws, in px: the room focus scrolls clear of (`11f`). */
  tallest: number
  toast?: PageToastContent
}

/**
 * The toast at the end of a page's column: an error stays with its close button, a neutral one
 * leaves by itself unless it offers an action, which stays with the action and its close button
 * until the next load. The column spreads `TOAST_ROOM` into its style.
 */
export function PageToasts(handle: Handle<PageToastsProps>) {
  return () => {
    let { tallest, toast } = handle.props
    let text =
      toast === undefined ? null : (
        <ToastText>
          {toast.message}
          {toast.detail === undefined ? null : <ToastDetail>{toast.detail}</ToastDetail>}
        </ToastText>
      )
    return (
      <ToastSlot tallest={tallest}>
        <ToastStack>
          <ToastAlerts>
            {toast?.tone === 'error' ? (
              <Toast tone="error">
                {text}
                <ToastClose />
              </Toast>
            ) : null}
          </ToastAlerts>
          <ToastStatuses>
            {toast?.tone === 'neutral' ? (
              <Toast isLeaving={toast.action === undefined} tone="neutral">
                {text}
                {toast.action === undefined ? null : (
                  <>
                    <ToastActionForm action={toast.action.action}>
                      {toast.action.label}
                    </ToastActionForm>
                    <ToastClose />
                  </>
                )}
              </Toast>
            ) : null}
          </ToastStatuses>
        </ToastStack>
      </ToastSlot>
    )
  }
}
