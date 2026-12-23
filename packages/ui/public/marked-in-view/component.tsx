import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { MARKED, showWhole } from '../marked-block.ts'

function showMarked(): void {
  for (let marked of document.querySelectorAll<HTMLElement>(MARKED)) {
    /* A list drawn once as a table and once for a phone marks the same item in both. */
    if (!marked.checkVisibility()) continue
    showWhole(marked)
    return
  }
}

/**
 * Keeps what the server marked with `autofocus` in sight, its whole row and not the focused link
 * alone (Publikace's `16y`). Drawn once by a page whose changes lead back to one of its rows; a
 * row already in sight stays where it is, and `scroll-margin` and `scroll-padding` keep it clear of
 * a sticky head, of a toast and of the address Safari floats over a phone's window.
 *
 * Script, because within a page change the browser moves the focus there without scrolling to it.
 * Without the runtime the page is loaded whole, and the browser scrolls to `autofocus` itself.
 */
export const MarkedInView = clientEntry(import.meta.url, function MarkedInView(handle: Handle) {
  let latest: Promise<AbortSignal> | null = null

  if (typeof window !== 'undefined') {
    window.addEventListener(
      'rmx:navigation',
      (event) => {
        if (event.frameTarget !== undefined || event.finished === latest) return
        let finished = event.finished
        latest = finished
        /* The mark is spent. Left there, it would take the focus and the window back to the row
           when this change fails, since the browser looks for it again and the page stays. */
        for (let marked of document.querySelectorAll(MARKED)) marked.removeAttribute('autofocus')
        /* `finished` waits for the navigation a redirect adds to put its address in place: in
           Safari the runtime takes the window back to the top when it was scrolled before that one.
           A change that failed or was stopped leaves the page, and the window stays with it. */
        finished.then(
          (stopped) => {
            if (!stopped.aborted && latest === finished && !handle.signal.aborted) showMarked()
          },
          () => {},
        )
      },
      { signal: handle.signal },
    )
  }

  /* A page loaded whole is shown once the island runs, since the browser scrolled only to the
     link. */
  return () => <span hidden mix={ref(() => showMarked())} />
})
