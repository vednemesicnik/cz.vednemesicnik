import type { Handle } from 'remix/component'
import { Toast } from '@vednemesicnik/ui/public/toast/component.tsx'
import { ToastAlerts } from '@vednemesicnik/ui/public/toast-alerts/component.tsx'
import { ToastClose } from '@vednemesicnik/ui/public/toast-close/component.tsx'
import { ToastDetail } from '@vednemesicnik/ui/public/toast-detail/component.tsx'
import { ToastSlot } from '@vednemesicnik/ui/public/toast-slot/component.tsx'
import { ToastStack } from '@vednemesicnik/ui/public/toast-stack/component.tsx'
import { ToastStatuses } from '@vednemesicnik/ui/public/toast-statuses/component.tsx'
import { ToastText } from '@vednemesicnik/ui/public/toast-text/component.tsx'

import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

export type PageToastsProps = {
  /** The report the previous request left for this page. */
  toast?: PageToast
}

/* Room for the tallest toast: new people invited while no e-mail is confirmed, with its second
   sentence, on a screen 320 px wide. The room may be more than the toast, never less. */
const TALLEST_TOAST = 162

/**
 * The toast at the end of a page's column: an error stays with its close button, a neutral one
 * leaves by itself. The column spreads `TOAST_ROOM` into its style.
 */
export function PageToasts(handle: Handle<PageToastsProps>) {
  return () => {
    let { toast } = handle.props
    return (
      <ToastSlot tallest={TALLEST_TOAST}>
        <ToastStack>
          <ToastAlerts>
            {toast?.tone === 'error' ? (
              <Toast tone="error">
                <ToastText>
                  {toast.message}
                  {toast.detail === undefined ? null : <ToastDetail>{toast.detail}</ToastDetail>}
                </ToastText>
                <ToastClose />
              </Toast>
            ) : null}
          </ToastAlerts>
          <ToastStatuses>
            {toast?.tone === 'neutral' ? (
              <Toast isLeaving tone="neutral">
                <ToastText>
                  {toast.message}
                  {toast.detail === undefined ? null : <ToastDetail>{toast.detail}</ToastDetail>}
                </ToastText>
              </Toast>
            ) : null}
          </ToastStatuses>
        </ToastStack>
      </ToastSlot>
    )
  }
}
