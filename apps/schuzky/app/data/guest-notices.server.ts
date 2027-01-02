import type { Database } from 'remix/data-table'
import { inList, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { type GuestNews, guestNews, type ToldNews } from '../domain/guest-news.ts'
import { stamp } from '../domain/time.ts'
import { clearGuestNews } from './guest-news-mark.server.ts'
import { inviteesOf } from './invitees.server.ts'
import { type MeetingInvitee, type PendingEmail, writeNotice } from './meetings.server.ts'
import {
  isUnconfirmed,
  NOTICE_SETTLES_AFTER,
  reopenNotice,
  writtenNotice,
} from './notice-attempts.server.ts'
import type { ToldArrangement } from './notices.server.ts'
import { notices, type NoticesRow } from './schema.generated.ts'
import { type MeetingStanding, readStanding } from './standing.server.ts'

/**
 * The app's e-mails to guests outside the domain about a confirmed meeting (`architecture.md`
 * § E-mail). Whoever records an outcome marks the meeting (`guest-news-mark.server.ts`); here one
 * transaction reads how the meeting stands, decides for each guest what they are still to be told,
 * writes the notices and takes the mark away, so two visits at once tell nobody twice.
 */

/** One e-mail to a guest, with what it says. */
export type GuestEmail = PendingEmail & {
  /** Whether the meeting's event has a Meet link, or one to come. */
  hasMeet: boolean
  news: GuestNews
}

export type GuestNoticeStore = {
  /**
   * Writes what the guests of meeting `key` are to be told at `at`. An e-mail without an answer
   * that says what still holds is opened again under its own key. Nothing is written, and the mark
   * stays, while the organiser's cancellation waits for the calendar.
   */
  claim(query: { at: Temporal.Instant; key: string }): Promise<GuestEmail[]>
  /** The meetings with something to tell or an e-mail without an answer at `at`. */
  waiting(at: Temporal.Instant): Promise<string[]>
}

type NewsFor = { at: Temporal.Instant; guest: MeetingInvitee; key: string; read: MeetingStanding }

/** What the e-mail of `row` told its guest. */
function toldNews(row: NoticesRow, at: Temporal.Instant): ToldNews {
  let isHeard = !isUnconfirmed(writtenNotice(row), at)
  if (row.kind === 'cancellation') return { isHeard, kind: 'cancellation' }
  /* The table's checks hold these for every other kind read here. */
  if (row.told_starts_at === null || row.told_ends_at === null) {
    throw new Error(`Notice ${row.id} does not say what it told.`)
  }
  let date = {
    endsAt: Temporal.PlainDateTime.from(row.told_ends_at),
    startsAt: Temporal.PlainDateTime.from(row.told_starts_at),
  }
  if (row.kind === 'date-dropped') return { date, isHeard, kind: 'date-dropped' }
  return {
    arrangement: { ...date, place: row.told_place ?? '' },
    isHeard,
    kind: row.kind === 'meeting-changed' ? 'meeting-changed' : 'date-confirmed',
  }
}

/** What the notice of `news` keeps of it. */
function toldBy(news: GuestNews): ToldArrangement {
  return 'arrangement' in news ? news.arrangement : { ...news.date, place: null }
}

/** Whether the e-mail of `row` says just what `news` does. */
function says(row: NoticesRow, news: GuestNews): boolean {
  let told = toldBy(news)
  return (
    row.kind === news.kind &&
    row.told_place === told.place &&
    row.told_starts_at !== null &&
    row.told_ends_at !== null &&
    told.startsAt.equals(row.told_starts_at) &&
    told.endsAt.equals(row.told_ends_at)
  )
}

/**
 * The meetings `waiting` names, or only `key` of them. A cancellation with no date told is not one
 * of these e-mails: it went to everybody invited, as the organiser cancelled.
 */
async function waitingKeys(
  database: Database,
  at: Temporal.Instant,
  key: string | null,
): Promise<string[]> {
  let settled = stamp(at.subtract(NOTICE_SETTLES_AFTER))
  let found = await database.exec(
    sql`SELECT meetings.key FROM meetings
      WHERE (${key} IS NULL OR meetings.key = ${key})
        AND (meetings.has_guest_news = 1 OR EXISTS (
          SELECT 1 FROM notices
          WHERE notices.meeting_key = meetings.key AND notices.status = 'pending'
            AND notices.told_starts_at IS NOT NULL AND notices.created_at <= ${settled}))
      ORDER BY meetings.rowid`,
  )
  return (found.rows ?? []).map((row) => readRow('meetings', row).text('key'))
}

/** The news e-mails of meeting `key` by the invitee they went to, the newest first. */
async function newsByInvitee(
  database: Database,
  key: string,
): Promise<Map<string | null, NoticesRow[]>> {
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let found = await database.exec(
    sql`SELECT * FROM notices WHERE meeting_key = ${key}
      AND kind IN ('cancellation', 'date-confirmed', 'date-dropped', 'meeting-changed')
      ORDER BY created_at DESC, rowid DESC`,
  )
  return Map.groupBy(readTableRows(notices, found), (row) => row.invitee_id)
}

/**
 * Writes the e-mail `guest` is to get at `at`, if any, and settles those without an answer: the
 * newest is opened again while it says what the guest is to be told, every other one counts as
 * failed.
 *
 * @param rows The guest's news e-mails, the newest first.
 */
async function writeNews(
  transaction: Database,
  { at, guest, key, read }: NewsFor,
  rows: readonly NoticesRow[],
): Promise<GuestEmail | null> {
  let { hasGuestNews, hasMeet, organiser, standing } = read
  let recipient = { email: guest.email, inviteeId: guest.id, isGuest: true }
  let unanswered = rows.filter(
    (row) =>
      row.status === 'pending' &&
      row.told_starts_at !== null &&
      isUnconfirmed(writtenNotice(row), at),
  )
  let newsAfter = (told: readonly NoticesRow[]) =>
    standing === null
      ? null
      : guestNews(
          standing,
          told.map((row) => toldNews(row, at)),
          at,
        )

  let [newest, ...earlier] = rows
  let again = newest !== undefined && unanswered.includes(newest) ? newest : null
  let newsAgain = again === null ? null : newsAfter(earlier)
  let isOpened = again !== null && newsAgain !== null && says(again, newsAgain)
  let given = unanswered.filter((row) => !isOpened || row !== again).map((row) => row.id)
  if (given.length > 0) {
    await transaction.updateMany(
      notices,
      { status: 'failed' },
      { where: inList(notices.id, given) },
    )
  }
  if (again !== null && newsAgain !== null && isOpened) {
    let email = await reopenNotice(transaction, writtenNotice(again), recipient, at)
    return { ...email, hasMeet, news: newsAgain }
  }

  /* Without the mark nothing happened since the last e-mails, and one that failed stays so. */
  if (!hasGuestNews && again === null) return null
  let news = newsAfter(rows)
  if (news === null) return null
  let email = await writeNotice(transaction, {
    ...recipient,
    at,
    key,
    kind: news.kind,
    organiser,
    told: toldBy(news),
  })
  return { ...email, hasMeet, news }
}

export function createGuestNoticeStore(database: Database): GuestNoticeStore {
  return {
    async claim({ at, key }) {
      /* Most visits have nothing to tell, and ask for no turn to write. */
      if ((await waitingKeys(database, at, key)).length === 0) return []

      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<GuestEmail[]> => {
          let read = await readStanding(transaction, key, at)
          if (read === null || read.isCancelling) return []
          await clearGuestNews(transaction, key)

          let written = await newsByInvitee(transaction, key)
          let emails: GuestEmail[] = []
          for (let guest of await inviteesOf(transaction, key)) {
            if (guest.kind !== 'guest') continue
            let rows = written.get(guest.id) ?? []
            let email = await writeNews(transaction, { at, guest, key, read }, rows)
            if (email !== null) emails.push(email)
          }
          return emails
        }),
      )
    },

    waiting: (at) => waitingKeys(database, at, null),
  }
}
