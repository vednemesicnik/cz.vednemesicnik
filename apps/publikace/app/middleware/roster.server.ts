import { createContextKey, type Middleware } from 'remix/router'

import type { RosterStore } from '../data/roster.server.ts'

/** The newsroom roster, for the actions under `/newsroom`. Read with `context.get(Roster)`. */
export const Roster = createContextKey<RosterStore>()

/** Handed in rather than built here, so a test runs on its own database. */
export function loadRoster(
  roster: RosterStore,
): Middleware<{ key: typeof Roster; property: 'roster'; value: RosterStore }> {
  return (context, next) => {
    context.set(Roster, roster)
    return next()
  }
}
