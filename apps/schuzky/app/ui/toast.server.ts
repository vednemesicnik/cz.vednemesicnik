import { Session } from 'remix/session'
import type { ToastTone } from '@vednemesicnik/ui/public/toast/component.tsx'

/**
 * The one-line report a request leaves for the page after it: a neutral one leaves by itself, an
 * error one stays with its close button until the next load.
 */
export type PageToast = { message: string; tone: ToastTone }

const TOAST_SESSION_KEY = 'toast'

/* The session is read back by its key from any context, whatever its params. */
type WithSession = { get(key: unknown): unknown }

/** Leaves a report for the page the redirect leads to. */
export function flashToast(context: WithSession, toast: PageToast): void {
  let session = context.get(Session) as Session
  session.flash(TOAST_SESSION_KEY, toast)
}

/** Picks up the report the previous request left, before the page is drawn. */
export function takeToast(context: WithSession): PageToast | undefined {
  let session = context.get(Session) as Session
  let toast: unknown = session.get(TOAST_SESSION_KEY)
  if (toast !== undefined) session.unset(TOAST_SESSION_KEY)
  if (typeof toast !== 'object' || toast === null) return undefined
  let { message, tone } = toast as Record<string, unknown>
  return typeof message === 'string' && (tone === 'error' || tone === 'neutral')
    ? { message, tone }
    : undefined
}
