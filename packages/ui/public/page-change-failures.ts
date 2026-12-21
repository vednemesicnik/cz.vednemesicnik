import type { NavigationEvent } from 'remix/component'

/**
 * Set on a form at a dialog's own address: where the page leads after its write went unanswered,
 * the address of the dialog's _Zrušit_, because the result shows on the page under the dialog and
 * not in the dialog (Publikace's `32c`).
 */
export const RETURN_ATTRIBUTE = 'data-return'

/** `RETURN_ATTRIBUTE` with the _Zrušit_ address, to spread onto the dialog's form or its button. */
export function returnMark(cancelHref: string): Record<string, string> {
  return { [RETURN_ATTRIBUTE]: cancelHref }
}

/**
 * Marks the region of a page's message while it says that the page's send got no answer
 * (Publikace's `20c`, `21d`, Žádosti's `10g`): the server's message from an earlier attempt steps
 * aside for it.
 */
export const NO_ANSWER_ATTRIBUTE = 'data-no-answer'

/**
 * What a page change that failed tells the person (Publikace's `32c`). A write's `href` is where
 * its result shows, or `null` when nothing names a page.
 */
export type PageChangeFailure = { kind: 'page' } | { href: string | null; kind: 'write' }

/**
 * A write gets the step that looks at the result, the page it was sent from, or the dialog's
 * _Zrušit_ when the form names one; reloading would ask for the form's own address, which only
 * takes a `POST`. Anything else gets the step that tries again (Publikace's `32c`).
 */
export function failureOf(change: {
  /**
   * The page on screen when it was sent, which the address bar may no longer show; `null` where
   * only the form can name it, as in a dialog.
   */
  fromUrl: string | null
  method: string
  returnHref: string | null
}): PageChangeFailure {
  if (change.method !== 'post') return { kind: 'page' }
  return { href: change.returnHref ?? change.fromUrl, kind: 'write' }
}

function returnHrefOf(event: NavigationEvent): string | null {
  return (
    event.submitter?.getAttribute(RETURN_ATTRIBUTE) ??
    event.element?.getAttribute(RETURN_ATTRIBUTE) ??
    null
  )
}

/* The watchers on the page now, each of which says a write that failed. */
const watchers = new Set<AbortSignal>()

/**
 * Whether something on the page says that a form's send failed, so that the page stays with what
 * the person has written rather than giving way to the error page (`resolve-page.ts`).
 */
export function isFailureSaid(): boolean {
  return watchers.size > 0
}

/**
 * Publikace's `20c`, `21d`, Žádosti's `10g`: tells `report` `true` with the address a write was sent
 * to when it got no answer, and `false` once a page stands. A failed `GET` is not told: a page with
 * a link of its own says it by its toast (`PageChangeFailure`).
 */
export function watchSendsWithoutAnswer(
  signal: AbortSignal,
  report: (isWithoutAnswer: boolean, to: string | null) => void,
): void {
  /* Registered first, so it has the address before the change below can fail; only the latest
     change is ever reported, and this is its address. */
  let latestTo: string | null = null
  window.addEventListener(
    'rmx:navigation',
    (event) => {
      if (event.frameTarget === undefined) latestTo = event.to
    },
    { signal },
  )
  watchPageChangeFailures({
    fromUrl: () => null,
    report(failure) {
      if (failure === null) report(false, null)
      else if (failure.kind === 'write') report(true, latestTo)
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
  if (options.signal.aborted) return
  watchers.add(options.signal)
  options.signal.addEventListener('abort', () => watchers.delete(options.signal), { once: true })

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
