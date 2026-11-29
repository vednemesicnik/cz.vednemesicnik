import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import {
  OPEN_PAGE,
  PAGE_CHANGE_FAILURE_ATTRIBUTE,
  PAGE_FAILED,
  type PageChangeFailure as Failure,
  WRITE_FAILED,
} from '../page-change.ts'
import { watchPageChangeFailures } from '../page-change-failures.ts'
import { Toast } from '../toast/component.tsx'
import { ToastActionLink } from '../toast-action-link/component.tsx'
import { ToastClose } from '../toast-close/component.tsx'
import { TOAST_CLOSED_ATTRIBUTE } from '../toast-closed.ts'
import { ToastText } from '../toast-text/component.tsx'

/* The mark the layout reads, around the toast and out of its way: the toast stays a flex item of
   the region, as the server's toasts are. */
const markStyle = css({ display: 'contents' })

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

    if (typeof window !== 'undefined') {
      watchPageChangeFailures({
        fromUrl: () => handle.props.pageHref,
        report(next) {
          if (next === null && failure === null) return
          failure = next
          mark
            ?.querySelector(`[${TOAST_CLOSED_ATTRIBUTE}]`)
            ?.removeAttribute(TOAST_CLOSED_ATTRIBUTE)
          handle.update()
        },
        signal: handle.signal,
      })
    }

    return () =>
      failure === null ? null : (
        <div
          mix={[
            markStyle,
            ref((node) => {
              mark = node as HTMLElement
            }),
          ]}
          {...{ [PAGE_CHANGE_FAILURE_ATTRIBUTE]: '' }}
        >
          <Toast tone="error">
            <ToastText>{failure.kind === 'write' ? WRITE_FAILED : PAGE_FAILED}</ToastText>
            {failure.kind === 'write' && failure.href !== null ? (
              <ToastActionLink href={failure.href}>{OPEN_PAGE}</ToastActionLink>
            ) : null}
            <ToastClose />
          </Toast>
        </div>
      )
  },
)
