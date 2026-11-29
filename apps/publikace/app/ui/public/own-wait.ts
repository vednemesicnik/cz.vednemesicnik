import type { Handle } from 'remix/component'

import { endsOwnWait } from './page-change.ts'

/**
 * Ends the own wait of an island's write (a spinner, locked controls, a line on a part) when its
 * page stands, fails or is stopped, and as soon as a page change that is not its own replaces it
 * (`32d`). The runtime fires `reloadComplete` for the latest reload only, so without the second a
 * replaced write would keep its mark beside the window's line until the new page stands.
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
