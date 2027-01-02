import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import type { Database } from 'remix/data-table'

import { createMeetingQueue } from '../calendar/meeting-queue.server.ts'
import { createGuestNoticeStore, type GuestEmail } from '../data/guest-notices.server.ts'
import { createMeetingStore, type Meeting, type PendingEmail } from '../data/meetings.server.ts'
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
 * it, a visit that only learnt of it does not, and the night's jobs send what is left. One
 * meeting's e-mails leave in the order they were written, or an older one could come last.
 */
export type GuestNews = {
  /** Resolves once nothing is on its way. */
  idle(): Promise<void>
  /**
   * Sends `emails` that the caller wrote about meeting `key`, such as its cancellation to everybody,
   * once those before them have left. Answers as `tell` does.
   */
  sendInTurn<Email extends PendingEmail>(
    key: string,
    name: string,
    emails: readonly Email[],
    noticeOf: (email: Email, link: string) => Notice,
    startedAt: number | undefined,
  ): Promise<number>
  /**
   * Sends what the guests of meeting `key` are to be told and answers how many e-mails left. Never
   * throws: the action before it has succeeded, and the meeting's mark keeps what was not written.
   *
   * @param startedAt When the page's request began. The page waits until 40 seconds after it; what
   * has not left by then goes on in the background, and the answer is 0.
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
  clock = now,
  database,
  origin,
  reportError,
  sendNotice,
}: {
  /** The time now; the suite hands in its own. */
  clock?: () => Temporal.Instant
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
  let { deliver } = createEmailSending(sending)
  let queue = createMeetingQueue()
  let running = new Set<Promise<number>>()

  /** Runs `send` after the meeting's earlier e-mails and answers how many left. Never throws. */
  function inTurn(key: string, send: () => Promise<number>): Promise<number> {
    let sent = queue(key, send).catch((error: unknown) => {
      reportError(error, 'mail')
      return 0
    })
    running.add(sent)
    void sent.finally(() => running.delete(sent))
    return sent
  }

  function tellGuests(key: string, at: Temporal.Instant): Promise<number> {
    return inTurn(key, async () => {
      let emails = await guestNotices.claim({ at, key })
      if (emails.length === 0) return 0
      let meeting = await meetings.find(key, at)
      if (meeting === null) return 0
      let about = { at, meeting, organiserName: await organiserNameOf(meeting) }
      let { sent } = await deliver(key, 'News to a guest', emails, (email, link) =>
        noticeOf(email, link, about),
      )
      return sent
    })
  }

  /** What `sent` answers, or 0 once the page that began at `startedAt` cannot wait any longer. */
  async function whilePageWaits(
    sent: Promise<number>,
    startedAt = performance.now(),
  ): Promise<number> {
    let timer: NodeJS.Timeout | undefined
    let left = Math.max(0, startedAt + PAGE_LAST_START_MS - performance.now())
    let tooLong = new Promise<number>((resolve) => {
      timer = setTimeout(() => resolve(0), left)
    })
    try {
      return await Promise.race([sent, tooLong])
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    async idle() {
      while (running.size > 0) await Promise.allSettled(running)
    },

    sendInTurn(key, name, emails, noticeOf, startedAt) {
      let sent = inTurn(key, async () => (await deliver(key, name, emails, noticeOf)).sent)
      return whilePageWaits(sent, startedAt)
    },

    tell: (key, startedAt) => whilePageWaits(tellGuests(key, clock()), startedAt),

    tellSoon(key) {
      void tellGuests(key, clock())
    },

    async tellWaiting(at) {
      for (let key of await guestNotices.waiting(at)) await tellGuests(key, at)
    },
  }
}
