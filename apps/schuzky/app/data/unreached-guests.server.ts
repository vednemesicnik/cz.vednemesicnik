import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { isOver } from '../domain/guest-news.ts'
import { CANCELLED_LINK_DAYS } from '../domain/guest-link-end.ts'
import { inviteesOf } from './invitees.server.ts'
import { isUnconfirmed, writtenNotice } from './notice-attempts.server.ts'
import { notices, type NoticesRow } from './schema.generated.ts'
import { readStanding } from './standing.server.ts'

/**
 * Whom the app's last e-mail about a confirmed or cancelled meeting did not reach, for the callout
 * the organiser sees at every opening (`14al`, `14t`). It is read from the notices, since the
 * e-mail may leave at night, when nobody is on the page.
 */

/** What these people do not know, or may not. */
export type Unreached = {
  about: 'cancellation' | 'date-dropped' | 'place-dropped' | 'when' | 'when-and-where'
  addresses: string[]
}

export type UnreachedStore = {
  /** `null` when everybody was reached, or nothing of it helps any more. */
  unreached(key: string, at: Temporal.Instant): Promise<Unreached | null>
}

function isNews(row: NoticesRow): boolean {
  return row.kind === 'cancellation' || row.told_starts_at !== null
}

/**
 * The newest news e-mail among `rows`, the newest first, when it failed and nothing has left since:
 * any later e-mail leads its reader to the meeting's page. A cancellation that went to everybody is
 * sent once, so one without an answer counts as failed; the others are sent again
 * (`guest-notices.server.ts`).
 */
function failedNews(rows: readonly NoticesRow[], at: Temporal.Instant): NoticesRow | null {
  let index = rows.findIndex(isNews)
  let news = rows[index]
  if (news === undefined) return null
  let isFailed =
    news.status === 'failed' ||
    (news.told_starts_at === null && isUnconfirmed(writtenNotice(news), at))
  if (!isFailed) return null
  return rows.slice(0, index).some((row) => row.status === 'sent') ? null : news
}

export function createUnreachedStore(database: Database): UnreachedStore {
  return {
    async unreached(key, at) {
      let read = await readStanding(database, key, at)
      if (read === null || read.standing === null) return null
      let { cancelledAt, hasMeet, standing } = read
      let isCancelled = standing.kind === 'cancelled'
      if (standing.kind === 'confirmed' && isOver(standing.arrangement, at)) return null
      if (isCancelled) {
        let until = cancelledAt?.add({ hours: CANCELLED_LINK_DAYS * 24 })
        if (until === undefined || Temporal.Instant.compare(at, until) >= 0) return null
      }

      /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
      let found = await database.exec(
        sql`SELECT * FROM notices WHERE meeting_key = ${key}
          ORDER BY created_at DESC, rowid DESC`,
      )
      let written = Map.groupBy(readTableRows(notices, found), (row) => row.invitee_id)
      let people = (await inviteesOf(database, key)).flatMap(({ email, id }) => {
        let rows = written.get(id) ?? []
        let failed = failedNews(rows, at)
        if (failed === null || (failed.kind === 'cancellation') !== isCancelled) return []
        return [{ email, failed, rows }]
      })
      if (standing.kind === 'open') {
        people = people.filter(({ failed }) => !hasEnded(failed, at))
      }
      if (people.length === 0) return null
      let addresses = people.map(({ email }) => email)
      if (standing.kind === 'cancelled') return { about: 'cancellation', addresses }
      if (standing.kind === 'open') return { about: 'date-dropped', addresses }
      if (standing.arrangement.place !== '') return { about: 'when-and-where', addresses }
      let isPlaceDropped = people.some(({ rows }) =>
        rows.some((row) => (row.told_place ?? '') !== ''),
      )
      if (isPlaceDropped) return { about: 'place-dropped', addresses }
      return { about: hasMeet ? 'when-and-where' : 'when', addresses }
    },
  }
}

/** Whether the date the e-mail of `row` told has ended at `at`. */
function hasEnded(row: NoticesRow, at: Temporal.Instant): boolean {
  if (row.told_starts_at === null || row.told_ends_at === null) return true
  return isOver(
    {
      endsAt: Temporal.PlainDateTime.from(row.told_ends_at),
      startsAt: Temporal.PlainDateTime.from(row.told_starts_at),
    },
    at,
  )
}
