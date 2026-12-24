import { createContextKey, type Middleware } from 'remix/router'

import type { ActivityOverviewStore } from '../data/activity-overview.server.ts'

/** How everybody stands in the activity question. Read with `context.get(ActivityOverview)`. */
export const ActivityOverview = createContextKey<ActivityOverviewStore>()

/** Handed in rather than built here, so a test runs on its own database. */
export function loadActivityOverview(overview: ActivityOverviewStore): Middleware<{
  key: typeof ActivityOverview
  property: 'activityOverview'
  value: ActivityOverviewStore
}> {
  return (context, next) => {
    context.set(ActivityOverview, overview)
    return next()
  }
}
