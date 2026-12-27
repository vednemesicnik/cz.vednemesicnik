import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { PageChangeFailure } from '../public/page-change-failure/component.tsx'
import { Toast, type ToastTone } from '../public/toast/component.tsx'
import { ToastAlerts } from '../public/toast-alerts/component.tsx'
import { ToastClose } from '../public/toast-close/component.tsx'
import { ToastDetail } from '../public/toast-detail/component.tsx'
import { pairScrollPadding } from '../public/toast-room.ts'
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
  /** Tells this report from the one the page showed before it. */
  id?: string
  message: string
  tone: ToastTone
}

export type PageToastsProps = {
  /**
   * The page says itself that its send got no answer (`NoAnswerMessage`), so a failed page change
   * is said here only when it was a page that could not be opened.
   */
  isSendSaidByPage?: boolean
  /**
   * A dialog stands over the page, which is `inert`: a failed page change is then said in the
   * dialog (`DialogBody`), not by a toast here that could be neither heard nor pressed.
   */
  isUnderDialog?: boolean
  /**
   * Where a send that failed can be looked at: the address of the request unless given. A page
   * drawn after a refused form, at an address that takes only that form, names its own, and
   * `null` says that no page shows it.
   */
  pageHref?: string | null
  /** The tallest toast the app draws, in px: the room focus scrolls clear of (`11f`). */
  tallest: number
  toast?: PageToastContent
}

/** The address of the page being drawn, a redirect's destination included. */
function requestHref(): string {
  let { url } = getContext()
  return url.pathname + url.search
}

/**
 * The toast at the end of a page's column: an error stays with its close button, a neutral one
 * leaves by itself unless it offers an action, which stays with the action and its close button
 * until the next load. Above it stands the toast of a page change that fails in the browser
 * (`PageChangeFailure`), told which page this is, since the address bar cannot say once a page
 * change failed. The column spreads `TOAST_ROOM` into its style.
 */
export function PageToasts(handle: Handle<PageToastsProps>) {
  return () => {
    let {
      isSendSaidByPage = false,
      isUnderDialog = false,
      pageHref = requestHref(),
      tallest,
      toast,
    } = handle.props
    let text =
      toast === undefined ? null : (
        <ToastText>
          {toast.message}
          {toast.detail === undefined ? null : <ToastDetail>{toast.detail}</ToastDetail>}
        </ToastText>
      )
    return (
      <ToastSlot tallest={tallest}>
        {toast === undefined ? null : <style>{pairScrollPadding(tallest)}</style>}
        <ToastStack>
          <ToastAlerts>
            {isUnderDialog ? null : (
              <PageChangeFailure isSendSaidByPage={isSendSaidByPage} pageHref={pageHref} />
            )}
            {toast?.tone === 'error' ? (
              <Toast id={toast.id} tone="error">
                {text}
                <ToastClose />
              </Toast>
            ) : null}
          </ToastAlerts>
          <ToastStatuses>
            {toast?.tone === 'neutral' ? (
              <Toast id={toast.id} isLeaving={toast.action === undefined} tone="neutral">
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
