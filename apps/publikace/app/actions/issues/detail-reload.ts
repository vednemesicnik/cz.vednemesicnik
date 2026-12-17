import { Session } from 'remix/session'

import { isKey } from '@vednemesicnik/server-kit/key.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { keptToasts } from '../../middleware/toasts.server.ts'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { formText } from './page-context.ts'
import type { PageContext } from './render.tsx'

/*
 * What the detail's own checks just changed, for the reload they start (`12q`, `12j`): the load
 * that asked, the issue, so it counts on that detail only, and the articles that turned
 * _Upraveno po schválení_, which that one reload keeps in place, tinted, with the sentence for a
 * screen reader. A plain value rather than a flash: a flash is gone after the next request that
 * reads the session, and the other check of the same load is one. The page asks its checks in turn
 * (`app/ui/public/detail-checks.ts`), so the second adds to what the first wrote.
 */
const DETAIL_CHECKED_SESSION_KEY = 'issueDetailChecked'

type DetailChecked = { load: string; name: string; revised: readonly string[] }

function readDetailChecked(session: Session | undefined, name: string): DetailChecked | null {
  let value = session?.get(DETAIL_CHECKED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { load, name: checkedName, revised } = value as Record<string, unknown>
  if (checkedName !== name || typeof load !== 'string' || !Array.isArray(revised)) return null
  return { load, name, revised: revised.filter((id): id is string => isRowId(id)) }
}

/** Records a change one of the checks of `load` found, beside what another one found before. */
export function recordDetailChecked(
  context: PageContext,
  name: string,
  revised: readonly string[],
): void {
  let session = context.get(Session) as Session | undefined
  let load = formText(context, 'load')
  if (session === undefined || !isKey(load)) return
  let earlier = readDetailChecked(session, name)
  let kept = earlier?.load === load ? earlier.revised : []
  session.set(DETAIL_CHECKED_SESSION_KEY, { load, name, revised: [...kept, ...revised] })
}

/**
 * The load a cookie the page set just before this request names: `CHECK_RELOAD_COOKIE`, the one
 * this request reloads, or `TOAST_CLOSED_COOKIE`, the one whose toast the person closed.
 */
export function loadInCookie(request: Request, cookie: string): string | null {
  for (let pair of (request.headers.get('Cookie') ?? '').split(';')) {
    let [name, value] = pair.trim().split('=')
    if (name === cookie && value !== undefined && isKey(value)) return value
  }
  return null
}

/**
 * Whether this load of the detail is the reload its own checks started, and what they found: only
 * when the page names the load whose checks recorded it, so a record whose reload never came,
 * left by a check that answered while the person acted or went elsewhere, counts for nothing. It
 * draws the toasts that load kept (`keepToasts`), or none when another load of the detail has
 * kept its own since, and draws them closed when the page says the person closed them (`11g`).
 * Read once either way.
 */
export function takeCheckReload(
  named: string | null,
  closed: string | null,
  session: Session | undefined,
  name: string,
): { revised: readonly string[]; toasts: readonly ToastMessage[] } | null {
  let checked = readDetailChecked(session, name)
  if (session?.get(DETAIL_CHECKED_SESSION_KEY) !== undefined) {
    session.unset(DETAIL_CHECKED_SESSION_KEY)
  }
  if (checked === null || named !== checked.load) return null
  let toasts = keptToasts(session, checked.load) ?? []
  return {
    revised: checked.revised,
    toasts:
      closed === checked.load ? toasts.map((toast) => ({ ...toast, isClosed: true })) : toasts,
  }
}
