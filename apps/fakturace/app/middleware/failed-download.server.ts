import { createContextKey, type Middleware } from 'remix/router'
import { Session } from 'remix/session'

const FAILED_DOWNLOAD_SESSION_KEY = 'failedDownload'

/** A file that could not be handed over: its name, and the address that hands it over. */
export type FailedDownload = { fileName: string; href: string }

/**
 * The download that failed, for the invoice's detail, where the person is sent: a download leaves its
 * page, so its own answer has nowhere to be read. `null` on every other page.
 */
export const FailedDownloadKey = createContextKey<FailedDownload | null>(null)

/* The session is read back by its key from any context, whatever its params. */
type WithSession = { get(key: unknown): unknown }

/** Leaves the failed download for the page the redirect leads to. */
export function flashFailedDownload(context: WithSession, download: FailedDownload): void {
  let session = context.get(Session) as Session
  session.flash(FAILED_DOWNLOAD_SESSION_KEY, download)
}

function readFailedDownload(value: unknown): FailedDownload | null {
  if (typeof value !== 'object' || value === null) return null
  let { fileName, href } = value as Record<string, unknown>
  return typeof fileName === 'string' && typeof href === 'string' ? { fileName, href } : null
}

/**
 * Picks the failed download up before the page is drawn: the page renders as a stream, so one
 * cleared while drawing could be cleared after the session was written back, and stay for good.
 */
export function takeFailedDownload(): Middleware<{
  key: typeof FailedDownloadKey
  value: FailedDownload | null
}> {
  return (context, next) => {
    let session = context.get(Session)
    let left: unknown = session?.get(FAILED_DOWNLOAD_SESSION_KEY)
    if (left !== undefined) session?.unset(FAILED_DOWNLOAD_SESSION_KEY)
    context.set(FailedDownloadKey, readFailedDownload(left))
    return next()
  }
}
