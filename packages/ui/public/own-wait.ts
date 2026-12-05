import type { Handle } from 'remix/component'

/**
 * A write's waiting mark comes this long after the first click, so an answer that is quicker draws
 * nothing (otvhtt91).
 */
export const WAIT_DELAY_MS = 300

/**
 * Set on the submit button of an island that draws its own wait, a spinner in the button or a line
 * on the part that changes: an app's window line stays away from its write, a redirect included
 * (Publikace's `32d`).
 */
export const OWN_WAIT_ATTRIBUTE = 'data-own-wait'

/** `OWN_WAIT_ATTRIBUTE`, to spread onto that button. */
export const OWN_WAIT_MARK = { [OWN_WAIT_ATTRIBUTE]: '' }

/**
 * Whether a page change the runtime reports ends the own wait of `form`'s write. A link, a step in
 * the history or another form replaces the write, so its mark goes; the form's own submission and
 * a change inside a named frame, which leaves the page's change running, do not.
 */
export function endsOwnWait(
  change: { element: object | null; frameTarget: string | undefined },
  form: object | null,
): boolean {
  if (change.frameTarget !== undefined) return false
  return form === null || change.element !== form
}

/**
 * Ends the own wait of an island's write (a spinner, locked controls, a line on a part) when its
 * page stands, fails or is stopped, and as soon as a page change that is not its own replaces it.
 * The runtime fires `reloadComplete` for the latest reload only, so without the second a replaced
 * write would keep its mark until the new page stands.
 *
 * `end` is called for every page change and each `reloadComplete`, so it does nothing while
 * nothing waits. `form` is read when a change starts, so it names the form as it is drawn then.
 */
export function watchOwnWaitEnd(
  handle: Pick<Handle, 'frame' | 'signal'>,
  options: { end: () => void; form: () => HTMLFormElement | null },
): void {
  handle.frame.addEventListener('reloadComplete', options.end, { signal: handle.signal })
  if (typeof window === 'undefined') return
  window.addEventListener(
    'rmx:navigation',
    (event) => {
      if (endsOwnWait(event, options.form())) options.end()
    },
    { signal: handle.signal },
  )
}
