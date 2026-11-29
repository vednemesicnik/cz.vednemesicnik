import type { Handle, NavigationEvent } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import {
  failureOf,
  OPEN_PAGE,
  PAGE_CHANGE_FAILURE_ATTRIBUTE,
  PAGE_FAILED,
  type PageChangeFailure as Failure,
  RETURN_ATTRIBUTE,
  WRITE_FAILED,
} from '../page-change.ts'
import { Toast } from '../toast/component.tsx'
import { ToastActionLink } from '../toast-action-link/component.tsx'
import { ToastClose } from '../toast-close/component.tsx'
import { TOAST_CLOSED_ATTRIBUTE } from '../toast-closed.ts'
import { ToastText } from '../toast-text/component.tsx'

/* The mark the layout reads, around the toast and out of its way: the toast stays a flex item of
   the region, as the server's toasts are. */
const markStyle = css({ display: 'contents' })

function returnHrefOf(event: NavigationEvent): string | null {
  return (
    event.submitter?.getAttribute(RETURN_ATTRIBUTE) ??
    event.element?.getAttribute(RETURN_ATTRIBUTE) ??
    null
  )
}

/**
 * The error toast of a page change that failed (`32c`), in the alert region beside the toasts the
 * server draws, so a screen reader hears it as it hears them. A link, a `GET` form or a step in the
 * history says to try the page again: the link is where it was and the address bar already shows
 * its page. A write whose answer did not come says to look at the result, with _Otevřít stránku_,
 * a link to the page it was sent from, because a reload would ask for the form's own address,
 * which only takes a `POST`. A page change that was stopped or replaced says nothing, and the
 * toast goes with the next page that stands. The toast is composed from `Toast`, as the server's
 * are.
 */
export type PageChangeFailureProps = {
  /**
   * The page on screen, as the server drew it, a redirect's destination included. Not the address
   * bar: a page change that failed leaves it at the link's or the form's address, while the old
   * page stays.
   */
  pageHref: string
}

export const PageChangeFailure = clientEntry(
  import.meta.url,
  function PageChangeFailure(handle: Handle<PageChangeFailureProps>) {
    let failure: Failure | null = null
    /*
     * `ToastClose` marks the toast closed on the element itself, which a render of this island
     * leaves alone, so a new failure opens it again: one the person closed must not hide the next.
     */
    let mark: HTMLElement | null = null
    let latest: Promise<AbortSignal> | null = null

    function watch(event: NavigationEvent): void {
      if (event.frameTarget !== undefined || event.finished === latest) return
      let finished = event.finished
      latest = finished
      let change = {
        fromUrl: handle.props.pageHref,
        method: event.method,
        returnHref: returnHrefOf(event),
      }
      finished.then(
        (signal) => {
          if (signal.aborted || failure === null) return
          failure = null
          handle.update()
        },
        () => {
          if (latest !== finished) return
          failure = failureOf(change)
          mark
            ?.querySelector(`[${TOAST_CLOSED_ATTRIBUTE}]`)
            ?.removeAttribute(TOAST_CLOSED_ATTRIBUTE)
          handle.update()
        },
      )
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('rmx:navigation', watch, { signal: handle.signal })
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
            {failure.kind === 'write' ? (
              <ToastActionLink href={failure.href}>{OPEN_PAGE}</ToastActionLink>
            ) : null}
            <ToastClose />
          </Toast>
        </div>
      )
  },
)
