import { Session } from 'remix/session'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { ArticleState } from '../../domain/article.ts'
import type { PageContext } from './render.tsx'

/*
 * Which issue's folder _Dokončit vydání_ found gone, for the Callout of the detail it redirects
 * to (`12i`). Kept by name, so it is shown on that issue's detail only, and taken once.
 */
const FOLDER_GONE_SESSION_KEY = 'issueFolderGone'

export function flashFolderGone(session: Session | undefined, name: string): void {
  session?.flash(FOLDER_GONE_SESSION_KEY, name)
}

export function takeFolderGone(session: Session | undefined, name: string): boolean {
  let value = session?.get(FOLDER_GONE_SESSION_KEY)
  if (value === undefined) return false
  session?.unset(FOLDER_GONE_SESSION_KEY)
  return value === name
}

/*
 * Which issue's link is fresh or renewed, so the detail it redirects to highlights the block and
 * focuses _Kopírovat_ until the next load (`12c`, `02d`). By name, and taken once.
 */
const LINK_CHANGED_SESSION_KEY = 'issueLinkChanged'

export function flashLinkChanged(session: Session | undefined, name: string): void {
  session?.flash(LINK_CHANGED_SESSION_KEY, name)
}

export function takeLinkChanged(session: Session | undefined, name: string): boolean {
  let value = session?.get(LINK_CHANGED_SESSION_KEY)
  if (value === undefined) return false
  session?.unset(LINK_CHANGED_SESSION_KEY)
  return value === name
}

/*
 * The artwork group just created, so the detail it redirects to puts it first, highlighted, with
 * focus on its _Kopírovat_ until the next load (`12e`). By its ID, and taken once.
 */
const GROUP_CHANGED_SESSION_KEY = 'artworkGroupChanged'

export function flashGroupChanged(session: Session | undefined, groupId: string): void {
  session?.flash(GROUP_CHANGED_SESSION_KEY, String(groupId))
}

export function takeGroupChanged(session: Session | undefined): string | null {
  let value = session?.get(GROUP_CHANGED_SESSION_KEY)
  if (value === undefined) return null
  session?.unset(GROUP_CHANGED_SESSION_KEY)
  return isRowId(value) ? value : null
}

/*
 * The article just handed over or back, kept for one load at the place its previous state gave
 * it, so the next row's button does not move under the hand (`12l`, as `13b`'s settled card). By
 * the article's ID, with that state and its handover's time, and taken once.
 */
const SETTLED_SESSION_KEY = 'handoverSettled'

export type SettledArticle = { at: string | null; id: string; state: ArticleState }

export function flashSettled(context: PageContext, settled: SettledArticle): void {
  ;(context.get(Session) as Session | undefined)?.flash(SETTLED_SESSION_KEY, settled)
}

export function takeSettled(session: Session | undefined): SettledArticle | null {
  let value = session?.get(SETTLED_SESSION_KEY)
  if (value === undefined) return null
  session?.unset(SETTLED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { at, id, state } = value as Record<string, unknown>
  if (!isRowId(id) || (state !== 'writing' && state !== 'handedOver')) return null
  return { at: typeof at === 'string' ? at : null, id, state }
}
