import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import {
  OPEN_PAGE,
  PAGE_CHANGE_FAILURE_ATTRIBUTE,
  PAGE_FAILED,
  WRITE_FAILED,
} from '../page-change.ts'
import {
  type PageChangeFailure as Failure,
  watchPageChangeFailures,
} from '@vednemesicnik/ui/public/page-change-failures.ts'
import { Toast } from '@vednemesicnik/ui/public/toast/component.tsx'
import { ToastActionLink } from '@vednemesicnik/ui/public/toast-action-link/component.tsx'
import { ToastClose } from '@vednemesicnik/ui/public/toast-close/component.tsx'
import { TOAST_CLOSED_ATTRIBUTE } from '@vednemesicnik/ui/public/toast-closed.ts'
import { handOverGoneToasts } from '@vednemesicnik/ui/public/toast-stack.ts'
import { ToastText } from '@vednemesicnik/ui/public/toast-text/component.tsx'

/* Always drawn, so the island has its node before a failure comes; with no toast in it the
   region's `vdm-toast-stack` takes its gap back. It carries the mark the layout reads only while a
   failure stands. A column that keeps the toast at its end, so a held height (`handOverGoneToasts`)
   puts the room above the toast and the toast 18 px above the window's edge. */
const markStyle = css({ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' })

export type PageChangeFailureProps = {
  /**
   * The page on screen, as the server drew it, a redirect's destination included. Not the address
   * bar: a page change that failed leaves it at the link's or the form's address, while the old
   * page stays.
   */
  pageHref: string
}

/**
 * The error toast of a page change that failed (`32c`), in the alert region beside the toasts the
 * server draws, so a screen reader hears it as it hears them. A link, a `GET` form or a step in the
 * history says to try the page again: the link is where it was and the address bar already shows
 * its page. A write whose answer did not come says to look at the result, with _Otevřít stránku_,
 * a link to the page it was sent from, because a reload would ask for the form's own address,
 * which only takes a `POST`. The toast goes with the next page that stands. It is composed from
 * `Toast`, as the server's are. While a dialog stands over the page, the page is `inert` and the
 * failure is the dialog's `PageChangeFailureCallout`.
 */
export const PageChangeFailure = clientEntry(
  import.meta.url,
  function PageChangeFailure(handle: Handle<PageChangeFailureProps>) {
    let failure: Failure | null = null
    /*
     * `ToastClose` marks the toast closed on the element itself, which a render of this island
     * leaves alone, so a new failure opens it again: one the person closed must not hide the next.
     */
    let mark: HTMLElement | null = null
    /* The room the server's gone toasts gave this one (`32e`), until the next page stands. */
    let heldHeight: number | null = null

    if (typeof window !== 'undefined') {
      watchPageChangeFailures({
        fromUrl: () => handle.props.pageHref,
        report(next) {
          if (next === null && failure === null) return
          if (next === null) heldHeight = null
          else if (failure === null && mark !== null) heldHeight = handOverGoneToasts(mark)
          failure = next
          mark
            ?.querySelector(`[${TOAST_CLOSED_ATTRIBUTE}]`)
            ?.removeAttribute(TOAST_CLOSED_ATTRIBUTE)
          handle.update()
        },
        signal: handle.signal,
      })
    }

    return () => (
      <div
        mix={[
          markStyle,
          ref((node) => {
            mark = node as HTMLElement
          }),
        ]}
        style={heldHeight === null ? undefined : { minBlockSize: `${heldHeight}px` }}
        {...(failure === null ? {} : { [PAGE_CHANGE_FAILURE_ATTRIBUTE]: '' })}
      >
        {failure === null ? null : (
          <Toast tone="error">
            <ToastText>{failure.kind === 'write' ? WRITE_FAILED : PAGE_FAILED}</ToastText>
            {failure.kind === 'write' && failure.href !== null ? (
              <ToastActionLink href={failure.href}>{OPEN_PAGE}</ToastActionLink>
            ) : null}
            <ToastClose />
          </Toast>
        )}
      </div>
    )
  },
)
