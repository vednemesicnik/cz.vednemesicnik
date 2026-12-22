import { remember } from '@epic-web/remember'

import { syncRoster } from './sync-roster.server'

// Publikace runs in the same process and answers only once the server listens.
const FIRST_RUN_DELAY_MS = 60 * 1000

// Half of the hour the administration promises, so one failed run still keeps it.
const SYNC_INTERVAL_MS = 30 * 60 * 1000

/**
 * Starts the sync of the newsroom's roster into the authors: a minute after the
 * start, then every 30 minutes, in-process like startEnrolmentRetention. A run
 * gives up long before the next one, so two never meet. Without the address or
 * the secret nothing starts. Called once from entry.server.
 */
export const startRosterSync = (): void => {
  const { ROSTER_SOURCE_SECRET: secret, ROSTER_SOURCE_URL: url } = process.env

  if (!secret || !url) return

  remember('rosterSync', () => {
    const run = () => syncRoster({ secret, url })
    setTimeout(run, FIRST_RUN_DELAY_MS).unref()
    return setInterval(run, SYNC_INTERVAL_MS).unref()
  })
}
