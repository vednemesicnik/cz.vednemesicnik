import { Session } from 'remix/session'
import type { ToastTone } from '@vednemesicnik/ui/public/toast/component.tsx'

import { newKey } from './key.server.ts'

/*
 * The one-line report a request leaves in the session for the page its redirect leads to, read
 * once: the Remix apps' toasts. Each app draws it with `packages/ui`'s toast and words it itself.
 */

/**
 * The report a request leaves for the page after it: a neutral one leaves by itself unless it
 * offers an action, and an error one stays with its close button until the next load.
 */
export type PageToast = {
  /** What the toast offers, such as _Vrátit_ after a removal: a form posting to `action`. */
  action?: { action: string; label: string }
  /** A second, quieter line, as how many people an e-mail went to. */
  detail?: string
  message: string
  tone: ToastTone
}

/**
 * A report as a page draws it. Its `id` is new on every page that has one, so that the same words
 * said twice in a row are two toasts.
 */
export type TakenToast = PageToast & { id: string }

const TOAST_SESSION_KEY = 'toast'

/* The app's own path: a form never posts off the site, whatever the session held. */
function isAction(value: unknown): value is { action: string; label: string } {
  if (typeof value !== 'object' || value === null) return false
  let { action, label } = value as Record<string, unknown>
  return typeof action === 'string' && /^\/(?![/\\])/.test(action) && typeof label === 'string'
}

/* The session is read back by its key from any context, whatever its params. */
type WithSession = { get(key: unknown): unknown }

/** Leaves a report for the page the redirect leads to. */
export function flashToast(context: WithSession, toast: PageToast): void {
  let session = context.get(Session) as Session
  session.flash(TOAST_SESSION_KEY, toast)
}

/** Picks up the report the previous request left, before the page is drawn. */
export function takeToast(context: WithSession): TakenToast | undefined {
  let session = context.get(Session) as Session
  let toast: unknown = session.get(TOAST_SESSION_KEY)
  if (toast !== undefined) session.unset(TOAST_SESSION_KEY)
  if (typeof toast !== 'object' || toast === null) return undefined
  let { action, detail, message, tone } = toast as Record<string, unknown>
  if (typeof message !== 'string' || (tone !== 'error' && tone !== 'neutral')) return undefined
  let taken: TakenToast = { id: newKey(), message, tone }
  if (typeof detail === 'string') taken.detail = detail
  if (isAction(action)) taken.action = { action: action.action, label: action.label }
  return taken
}
