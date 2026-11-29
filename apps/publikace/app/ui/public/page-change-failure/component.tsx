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
import { ToastClose } from '../toast-close/component.tsx'
import { ToastErrorIcon } from '../toast-error-icon/component.tsx'
import { CLOSE_TOAST_LABEL, TOAST_CLOSED_ATTRIBUTE } from '../toast-closed.ts'

/* As the toasts the server draws: a closed one hides and keeps its room (`11g`, `11f`). */
const closedStyle = css({ [`&[${TOAST_CLOSED_ATTRIBUTE}]`]: { visibility: 'hidden' } })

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
 * which only takes a `POST`. A
 * page change that was stopped or replaced says nothing, and the toast goes with the next page
 * that stands.
 */
export const PageChangeFailure = clientEntry(
  import.meta.url,
  function PageChangeFailure(handle: Handle) {
    let failure: Failure | null = null
    /*
     * `ToastClose` marks the toast closed on the element itself, which a render of this island
     * leaves alone, so a new failure opens it again: one the person closed must not hide the next.
     */
    let toast: HTMLElement | null = null
    let latest: Promise<AbortSignal> | null = null
    /*
     * The address of the page on screen. Not the history entry being left: a page change that
     * failed leaves the address bar at its destination, a link's or a form's, while the old page
     * stays, so only an arrival tells where the person is.
     */
    let shownUrl = typeof location === 'undefined' ? '' : location.href

    function watch(event: NavigationEvent): void {
      if (event.frameTarget !== undefined || event.finished === latest) return
      let finished = event.finished
      latest = finished
      let change = {
        fromUrl: shownUrl,
        method: event.method,
        returnHref: returnHrefOf(event),
      }
      finished.then(
        (signal) => {
          if (signal.aborted) return
          shownUrl = location.href
          if (failure === null) return
          failure = null
          handle.update()
        },
        () => {
          if (latest !== finished) return
          failure = failureOf(change)
          toast?.removeAttribute(TOAST_CLOSED_ATTRIBUTE)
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
          class="vdm-toast vdm-toast--error"
          mix={[
            closedStyle,
            ref((node) => {
              toast = node as HTMLElement
            }),
          ]}
          {...{ [PAGE_CHANGE_FAILURE_ATTRIBUTE]: '' }}
        >
          <ToastErrorIcon />
          <span class="vdm-toast__text">
            {failure.kind === 'write' ? WRITE_FAILED : PAGE_FAILED}
          </span>
          {failure.kind === 'write' ? (
            /* A link, since it only opens a page, drawn as the toast's action button; inline,
               because `css()` loses to the design system's own rule for links. */
            <a class="vdm-toast__action" href={failure.href} style={{ textDecoration: 'none' }}>
              {OPEN_PAGE}
            </a>
          ) : null}
          <ToastClose label={CLOSE_TOAST_LABEL} />
        </div>
      )
  },
)
