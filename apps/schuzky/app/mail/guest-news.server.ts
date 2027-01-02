import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import type { Database } from 'remix/data-table'

import { createMeetingQueue } from '../calendar/meeting-queue.server.ts'
import { createGuestNoticeStore, type GuestEmail } from '../data/guest-notices.server.ts'
import { createMeetingStore, type Meeting } from '../data/meetings.server.ts'
import { createNoticeStore } from '../data/notices.server.ts'
import { arrangementChange, type NewsDate } from '../domain/guest-news.ts'
import { now } from '../domain/time.ts'
import { createEmailSending, PAGE_LAST_START_MS } from './email-sending.ts'
import { noticeMeetingOf } from './notice-meeting.ts'
import { createOrganiserNameOf } from './organiser-name.ts'
import type { Notice, SendNotice } from './send-notice.server.ts'

/**
 * The sending of the app's e-mails to guests outside the domain about a confirmed meeting
 * (`architecture.md` § E-mail), after whatever wrote its outcome: the organiser's action waits for
 * it, a visit that only learnt of it does not, and the night's jobs send what is left.
 */
export type GuestNews = {
  /** Resolves once nothing sent in the background is on its way. */
  idle(): Promise<void>
  /**
   * Sends what the guests of meeting `key` are to be told and answers how many e-mails left. Never
   * throws: the action before it has succeeded, and the meeting's mark keeps what was not written.
   *
   * @param startedAt When the page's request began, past which no e-mail starts too late.
   */
  tell(key: string, startedAt: number | undefined): Promise<number>
  /** The same in the background, for a page that does not wait. */
  tellSoon(key: string): void
  /** Sends what waits in every meeting, for a job. */
  tellWaiting(at: Temporal.Instant): Promise<void>
}

/** A date as an e-mail carries it. */
function windowOf({ endsAt, startsAt }: NewsDate): { end: string; start: string } {
  return {
    end: endsAt.toString({ smallestUnit: 'minute' }),
    start: startsAt.toString({ smallestUnit: 'minute' }),
  }
}

/** The e-mail `email` is sent as, about `meeting` as it stands at `at`. */
function noticeOf(
  { email: to, hasMeet, mailKey, news }: GuestEmail,
  link: string,
  { at, meeting, organiserName }: { at: Temporal.Instant; meeting: Meeting; organiserName: string },
): Notice {
  let common = {
    idempotencyKey: mailKey,
    isGuest: true as const,
    link,
    meeting: noticeMeetingOf(meeting, at),
    organiser: { email: meeting.organiser, name: organiserName },
    to,
  }
  switch (news.kind) {
    case 'cancellation':
      return {
        ...common,
        dates: [windowOf(news.date)],
        isToldByCalendar: true,
        kind: 'cancellation',
      }
    case 'date-confirmed': {
      let { arrangement } = news
      let { place } = arrangement
      return {
        ...common,
        kind: 'date-confirmed',
        now: { ...windowOf(arrangement), hasMeet, place },
      }
    }
    case 'date-dropped':
      return { ...common, date: windowOf(news.date), kind: 'date-dropped' }
    case 'meeting-changed': {
      let { arrangement, before } = news
      return {
        ...common,
        before: { ...windowOf(before), place: before.place },
        change: arrangementChange(before, arrangement),
        kind: 'meeting-changed',
        now: { ...windowOf(arrangement), hasMeet, place: arrangement.place },
      }
    }
  }
}

export function createGuestNews({
  database,
  origin,
  reportError,
  sendNotice,
}: {
  database: Database
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}): GuestNews {
  let guestNotices = createGuestNoticeStore(database)
  let meetings = createMeetingStore(database)
  let organiserNameOf = createOrganiserNameOf({ people: createPeopleStore(database) })
  let sending = { notices: createNoticeStore(database), origin, reportError, sendNotice }
  let onPage = createEmailSending({ ...sending, lastStartMs: PAGE_LAST_START_MS })
  let inBackground = createEmailSending(sending)
  /* One meeting's e-mails leave in the order they were written, or an older date could come last. */
  let queue = createMeetingQueue()
  let running = new Set<Promise<number>>()

  async function send(
    key: string,
    at: Temporal.Instant,
    { deliver }: Pick<typeof onPage, 'deliver'>,
    startedAt?: number,
  ): Promise<number> {
    try {
      return await queue(key, async () => {
        let emails = await guestNotices.claim({ at, key })
        if (emails.length === 0) return 0
        let meeting = await meetings.find(key, at)
        if (meeting === null) return 0
        let about = { at, meeting, organiserName: await organiserNameOf(meeting) }
        let { sent } = await deliver(
          key,
          'News to a guest',
          emails,
          (email, link) => noticeOf(email, link, about),
          startedAt,
        )
        return sent
      })
    } catch (error) {
      reportError(error, 'mail')
      return 0
    }
  }

  return {
    async idle() {
      while (running.size > 0) await Promise.allSettled(running)
    },

    tell: (key, startedAt) => send(key, now(), onPage, startedAt),

    tellSoon(key) {
      let sent = send(key, now(), inBackground)
      running.add(sent)
      void sent.finally(() => running.delete(sent))
    },

    async tellWaiting(at) {
      for (let key of await guestNotices.waiting(at)) await send(key, at, inBackground)
    },
  }
}
