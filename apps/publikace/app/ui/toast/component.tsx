import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { PageChangeFailure } from '../public/page-change-failure/component.tsx'
import { Toast, type ToastTone } from '../public/toast/component.tsx'
import { ToastClose } from '../public/toast-close/component.tsx'
import { ToastDetail } from '../public/toast-detail/component.tsx'
import { ToastText } from '../public/toast-text/component.tsx'
import { ToastActionForm } from '../toast-action-form/component.tsx'

/**
 * An action the toast offers, such as _Vrátit_ after _Je to souhlas_ (`13b`): a form posting to
 * `action`, so it works with no script, as the same button on the card does.
 */
export type ToastAction = { action: string; label: string }

/**
 * `detail` is the line under the message: who and when, in the shape of a tag's line, when
 * somebody else got there first (`12l`, _21. 11. v 9:40 · Jana Veselá_), or the addresses an
 * e-mail went to or did not (`12y`), an error's toast included.
 */
export type ToastMessage = {
  action?: ToastAction
  detail?: string
  /**
   * Drawn closed: the person closed it before the page reloaded itself (`11g`), so it keeps its
   * room and stays out of sight. Never kept in the session.
   */
  isClosed?: boolean
  message: string
  tone: ToastTone
}

export type ToastsProps = {
  /**
   * A dialog stands over the page, which is `inert`: a failed page change is then the dialog's
   * Callout (`DialogBody`, `32c`), not a toast here that could be neither heard nor pressed.
   */
  isUnderDialog?: boolean
  messages: readonly ToastMessage[]
}

/*
 * Where the stack stands is the page's to decide (`Layout`), because the room the page leaves
 * for it is counted from the page's own padding.
 *
 * The browser runtime draws the next page into the same document, so these regions stay and a
 * message put into them is announced: a confirmation politely, from `status`, an error at once,
 * from `alert`. Two sibling regions rather than one inside the other, which a screen reader may
 * read twice. A confirmation leaves by itself after five seconds, in CSS; an error stays, because
 * it asks for a step and could otherwise leave before it is read.
 *
 * No gap between the regions: a page has one toast at most, because the session carries one
 * message, so one of them is always empty, and a gap beside it would push the toast off its place
 * and give an empty stack a height.
 */
const stackStyle = css({
  display: 'flex',
  flexDirection: 'column',
  pointerEvents: 'none',
})

const regionStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/**
 * The toasts the previous request left for this page, each composed from `Toast`, and in the alert
 * region the toast of a page change that fails in the browser (`PageChangeFailure`, `32c`), told
 * which page this is: the address bar cannot say once a page change failed.
 */
export function Toasts(handle: Handle<ToastsProps>) {
  return () => {
    let { isUnderDialog, messages } = handle.props
    let { url } = getContext()
    let pageHref = url.pathname + url.search
    let errors = messages.filter((toast) => toast.tone === 'error')
    let confirmations = messages.filter((toast) => toast.tone === 'neutral')

    return (
      <div mix={stackStyle}>
        <div mix={regionStyle} role="alert">
          {isUnderDialog === true ? null : <PageChangeFailure pageHref={pageHref} />}
          {errors.map((toast) => (
            <Toast isClosed={toast.isClosed} tone="error">
              <ToastText>
                {toast.message}
                {toast.detail === undefined ? null : <ToastDetail>{toast.detail}</ToastDetail>}
              </ToastText>
              <ToastClose />
            </Toast>
          ))}
        </div>
        <div mix={regionStyle} role="status">
          {confirmations.map((toast) => (
            <Toast isClosed={toast.isClosed} isLeaving={toast.action === undefined} tone="neutral">
              <ToastText>
                {toast.message}
                {toast.detail === undefined ? null : <ToastDetail>{toast.detail}</ToastDetail>}
              </ToastText>
              {toast.action === undefined ? null : (
                <>
                  <ToastActionForm action={toast.action.action}>
                    {toast.action.label}
                  </ToastActionForm>
                  <ToastClose />
                </>
              )}
            </Toast>
          ))}
        </div>
      </div>
    )
  }
}
