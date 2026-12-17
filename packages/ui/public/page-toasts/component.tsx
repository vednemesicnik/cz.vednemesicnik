import type { Handle } from 'remix/component'

import { Toast, type ToastTone } from '../toast/component.tsx'
import { ToastAlerts } from '../toast-alerts/component.tsx'
import { ToastClose } from '../toast-close/component.tsx'
import { ToastDetail } from '../toast-detail/component.tsx'
import { ToastSlot } from '../toast-slot/component.tsx'
import { ToastStack } from '../toast-stack/component.tsx'
import { ToastStatuses } from '../toast-statuses/component.tsx'
import { ToastText } from '../toast-text/component.tsx'

/** The one-line report the previous request left for this page, as the server kit flashes it. */
export type PageToastContent = {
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
 * leaves by itself. The column spreads `TOAST_ROOM` into its style.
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
              <Toast isLeaving tone="neutral">
                {text}
              </Toast>
            ) : null}
          </ToastStatuses>
        </ToastStack>
      </ToastSlot>
    )
  }
}
