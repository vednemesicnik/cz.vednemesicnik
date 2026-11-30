import type { NavigationEvent } from 'remix/component'

import { failureOf, type PageChangeFailure, RETURN_ATTRIBUTE } from './page-change.ts'

function returnHrefOf(event: NavigationEvent): string | null {
  return (
    event.submitter?.getAttribute(RETURN_ATTRIBUTE) ??
    event.element?.getAttribute(RETURN_ATTRIBUTE) ??
    null
  )
}

/**
 * `20c`, `21d`: tells `report` `true` when a write of a link page got no answer and `false` once a
 * page stands. A link page's only page change is its form's send, so a failed `GET` says nothing.
 */
export function watchSendsWithoutAnswer(
  signal: AbortSignal,
  report: (isWithoutAnswer: boolean) => void,
): void {
  watchPageChangeFailures({
    fromUrl: () => null,
    report(failure) {
      if (failure === null) report(false)
      else if (failure.kind === 'write') report(true)
    },
    signal,
  })
}

/**
 * Follows the page changes the browser runtime reports and tells `report` what the latest one that
 * failed means (`32c`), and `null` once a page stands. A change that was stopped or replaced
 * reports nothing. The runtime reports each change once per `finished`, a submitter outside its
 * form twice with the same one, and a replacement before the old `finished` settles, so only the
 * latest change is ever reported. The toast on a page and the Callout in a dialog both read it.
 */
export function watchPageChangeFailures(options: {
  /** The page on screen when a change starts, which the address bar may no longer show. */
  fromUrl: () => string | null
  report: (failure: PageChangeFailure | null) => void
  signal: AbortSignal
}): void {
  let latest: Promise<AbortSignal> | null = null
  window.addEventListener(
    'rmx:navigation',
    (event) => {
      if (event.frameTarget !== undefined || event.finished === latest) return
      let finished = event.finished
      latest = finished
      let change = {
        fromUrl: options.fromUrl(),
        method: event.method,
        returnHref: returnHrefOf(event),
      }
      finished.then(
        (signal) => {
          if (!signal.aborted) options.report(null)
        },
        () => {
          if (latest === finished) options.report(failureOf(change))
        },
      )
    },
    { signal: options.signal },
  )
}
