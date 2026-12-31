import { createContextKey, type Middleware } from 'remix/router'
import { Session } from 'remix/session'

const DOWNLOAD_SESSION_KEY = 'waitingDownload'

/** The address of a file the next page hands over as it opens. `null` on every other page. */
export const WaitingDownloadKey = createContextKey<string | null>(null)

/* The session is read back by its key from any context, whatever its params. */
type WithSession = { get(key: unknown): unknown }

/** Leaves the file for the page the redirect leads to, once: a reload does not download it again. */
export function flashDownload(context: WithSession, href: string): void {
  let session = context.get(Session) as Session
  session.flash(DOWNLOAD_SESSION_KEY, href)
}

/** Picks the file up before the page is drawn, as `takeFailedDownload` does and for its reason. */
export function takeWaitingDownload(): Middleware<{
  key: typeof WaitingDownloadKey
  value: string | null
}> {
  return (context, next) => {
    let session = context.get(Session)
    let left: unknown = session?.get(DOWNLOAD_SESSION_KEY)
    if (left !== undefined) session?.unset(DOWNLOAD_SESSION_KEY)
    context.set(WaitingDownloadKey, typeof left === 'string' ? left : null)
    return next()
  }
}
