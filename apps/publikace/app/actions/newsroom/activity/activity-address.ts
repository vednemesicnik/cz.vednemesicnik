import { pageNumberOf } from '@vednemesicnik/server-kit/page-number.ts'

import { ACTIVITY_FILTERS, type ActivityFilter } from '../../../domain/activity-list.ts'
import { routes } from '../../../routes.ts'

/** What the list shows, kept in its address (`18a`). */
export type ActivityView = { filter: ActivityFilter; page: number }

export function activityViewOf({ url }: { url: URL }): ActivityView {
  let sent = url.searchParams.get('state')
  return {
    filter: ACTIVITY_FILTERS.find((filter) => filter === sent) ?? 'waiting',
    page: pageNumberOf(url.searchParams.get('page')) ?? 1,
  }
}

function withActivityView(path: string, { filter, page }: ActivityView): string {
  let search = new URLSearchParams()
  if (filter !== 'waiting') search.set('state', filter)
  if (page > 1) search.set('page', String(page))
  return search.size === 0 ? path : `${path}?${search}`
}

export function activityHref(view: ActivityView): string {
  return withActivityView(routes.newsroom.activity.index.href(), view)
}

/** Where _Zapsat, že pokračuje_ posts for the round, back to the same view. */
export function confirmHref(roundId: string, view: ActivityView): string {
  return withActivityView(routes.newsroom.activity.confirm.href({ id: roundId }), view)
}
