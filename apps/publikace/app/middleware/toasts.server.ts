import { createContextKey, type Middleware } from 'remix/router'
import { Session } from 'remix/session'

import { isKey, newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { ToastTone } from '@vednemesicnik/ui/public/toast/component.tsx'
import type { ToastAction, ToastMessage } from '../ui/toast/component.tsx'

const TOAST_SESSION_KEY = 'toast'

/**
 * The one-line report of something the page you land on does not show by itself, like
 * _eva@vednemesicnik.test má přístup._ after adding (`14b`). Read with `context.get(Toasts)`.
 */
export const Toasts = createContextKey<readonly ToastMessage[]>([])

/** Leaves a message for the page the browser is about to be sent to. */
export function flashToast(
  context: { get(key: typeof Session): Session | undefined },
  message: string,
  tone: ToastTone = 'neutral',
  action?: ToastAction,
  detail?: string,
): void {
  let toast: ToastMessage = { id: newKey(), message, tone }
  if (action !== undefined) toast.action = action
  if (detail !== undefined) toast.detail = detail
  context.get(Session)?.flash(TOAST_SESSION_KEY, toast)
}

/**
 * Picks up the message the previous request left, before the page is drawn.
 *
 * Here and not in the component that draws it: the page renders as a stream, and a message
 * cleared while drawing could be cleared after the session was already written back, to be
 * shown again on every page. The `unset` also makes sure the session is saved without it.
 */
export function takeToasts(): Middleware<{
  key: typeof Toasts
  property: 'toasts'
  value: readonly ToastMessage[]
}> {
  return (context, next) => {
    let session = context.get(Session)
    let message = session?.get(TOAST_SESSION_KEY)
    if (message !== undefined) session?.unset(TOAST_SESSION_KEY)

    let toast = readToast(message)
    context.set(Toasts, toast === null ? [] : [toast])
    return next()
  }
}

const KEPT_TOASTS_SESSION_KEY = 'keptToasts'

/**
 * Keeps the toasts a page showed, none included, for a reload of that very load, named by
 * `scope`. The flash is gone once a page has shown it, and a reload the page starts by itself
 * would otherwise draw it away. One page's at a time: the next load that keeps replaces it.
 */
export function keepToasts(
  session: Session | undefined,
  scope: string,
  toasts: readonly ToastMessage[],
): void {
  session?.set(KEPT_TOASTS_SESSION_KEY, { scope, toasts })
}

/**
 * The toasts kept for `scope`, read as a flashed one is, or `null` when what the session keeps is
 * another load's.
 */
export function keptToasts(
  session: Session | undefined,
  scope: string,
): readonly ToastMessage[] | null {
  let value = session?.get(KEPT_TOASTS_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { scope: keptScope, toasts } = value as { scope?: unknown; toasts?: unknown }
  if (keptScope !== scope || !Array.isArray(toasts)) return null
  return toasts.map(readToast).filter((toast) => toast !== null)
}

function readToast(value: unknown): ToastMessage | null {
  if (typeof value !== 'object' || value === null) return null
  let { action, detail, id, message, tone } = value as {
    action?: unknown
    detail?: unknown
    id?: unknown
    message?: unknown
    tone?: unknown
  }
  if (typeof message !== 'string' || message === '') return null
  let toast: ToastMessage = { message, tone: tone === 'error' ? 'error' : 'neutral' }
  if (isKey(id)) toast.id = id
  if (typeof detail === 'string' && detail !== '') toast.detail = detail
  let read = readAction(action)
  return read === null ? toast : { ...toast, action: read }
}

/*
 * Only a path of this app: the action is a form the page draws, with the CSRF token in it. A
 * second slash or a backslash after the first would make the browser read another host.
 */
function readAction(value: unknown): ToastAction | null {
  if (typeof value !== 'object' || value === null) return null
  let { action, label } = value as { action?: unknown; label?: unknown }
  if (typeof action !== 'string' || !/^\/(?![/\\])/.test(action)) return null
  return typeof label === 'string' && label !== '' ? { action, label } : null
}
