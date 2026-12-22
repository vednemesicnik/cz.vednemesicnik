import * as Sentry from '@sentry/react-router'

import { publishAccountEvent } from '~/utils/sse/publish-account-event.server'

import { applyRoster } from './apply-roster.server'
import { fetchRoster } from './fetch-roster.server'

/**
 * One run of the roster sync: asks Publikace, writes the authors and tells the
 * open administration pages. Never throws: a failed run changes nothing, is
 * reported, and the next one tries again. The log names ids only.
 *
 * @param source - Where Publikace is and the secret it knows the web by.
 */
export const syncRoster = async (
  source: Parameters<typeof fetchRoster>[0],
): Promise<void> => {
  try {
    const { changes, links, missingRosterIds, releasedAuthorIds } =
      await applyRoster(await fetchRoster(source))

    for (const { change, entityId } of changes) {
      publishAccountEvent({ change, entity: 'author', entityId })
      // The only trace of which author to look for in a backup.
      if (change === 'delete') {
        console.info(`[roster] author ${entityId} deleted`)
      }
    }

    for (const authorId of releasedAuthorIds) {
      console.info(`[roster] author ${authorId} untied`)
    }

    for (const { authorId, rosterId } of links) {
      console.info(`[roster] author ${authorId} is person ${rosterId}`)
    }

    if (changes.length > 0) {
      console.info(`[roster] ${changes.length} authors changed`)
    }

    // An older database behind Publikace, or a row lost there by accident.
    if (missingRosterIds.length > 0) {
      console.warn(`[roster] missing: ${missingRosterIds.join(', ')}`)
      if (process.env.SENTRY_DSN) {
        Sentry.captureMessage('[roster] people are missing from the roster', {
          extra: { missingRosterIds },
          level: 'warning',
        })
      }
    }
  } catch (error) {
    console.error('[roster] the sync failed', error)
    if (process.env.SENTRY_DSN) Sentry.captureException(error)
  }
}
