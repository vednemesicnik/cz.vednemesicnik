import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { WaitingDownloadKey } from '../../middleware/waiting-download.server.ts'

/**
 * Hands over the file the page was opened with: the page goes to the file itself, which the browser
 * saves without leaving the page, and without a script. A file that cannot be had leads to the
 * invoice instead, which says so.
 *
 * It waits a second, because a page changed in place writes its own address last: a file asked for
 * before that ends the change, and the address stays at the question that was answered.
 */
export function WaitingDownload(_handle: Handle) {
  return () => {
    let href = getContext().get(WaitingDownloadKey)
    return href === null ? null : <meta content={`1; url=${href}`} httpEquiv="refresh" />
  }
}
