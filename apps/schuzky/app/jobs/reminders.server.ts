import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import { createMeetingStore, type Meeting } from '../data/meetings.server.ts'
import { createNoticeStore } from '../data/notices.server.ts'
import { createTimedNoticeStore } from '../data/timed-notices.server.ts'
import { createUserStore } from '../data/users.server.ts'
import { datesToCome } from '../domain/cancellation.ts'
import { createEmailSending } from '../mail/email-sending.ts'
import { noticeKey } from '../mail/notice-key.ts'
import { noticeMeetingOf } from '../mail/notice-meeting.ts'
import { createOrganiserNameOf } from '../mail/organiser-name.ts'
import type { SendNotice } from '../mail/send-notice.server.ts'
import type { JobReport } from './job-work.server.ts'
import { writeReminderRun } from './reminder-run.ts'

/**
 * _Připomínky_: the e-mails the app sends by itself in the morning. A meeting that fails is
 * reported and the others go on; what went wrong is in the run's record.
 */
export function createReminders({
  database,
  origin,
  reportError,
  sendNotice,
}: {
  database: Database
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
}): (at: Temporal.Instant) => Promise<JobReport> {
  let meetings = createMeetingStore(database)
  let timedNotices = createTimedNoticeStore(database)
  let organiserNameOf = createOrganiserNameOf({ users: createUserStore(database) })
  let { deliver } = createEmailSending({
    notices: createNoticeStore(database),
    origin,
    reportError,
    sendNotice,
  })

  async function meetingAt(key: string, at: Temporal.Instant): Promise<Meeting> {
    let meeting = await meetings.find(key, at)
    if (meeting === null) throw new Error(`Meeting ${key} is gone`)
    return meeting
  }

  /** Reminds the meeting's voters; answers how many e-mails nobody confirmed. */
  async function remindVoters(key: string, at: Temporal.Instant): Promise<number> {
    let result = await timedNotices.remindVoters({ at, key })
    if (result.status === 'notice-cap') {
      throw new Error(
        `Meeting ${key} not reminded: ${result.recipients} e-mails, ${result.remaining} left today`,
      )
    }
    if (result.reminders.length === 0) return result.unsettled
    let meeting = await meetingAt(key, at)
    let carried = noticeMeetingOf(meeting, at)
    let organiser = { email: meeting.organiser, name: await organiserNameOf(meeting) }
    let { failed } = await deliver(key, 'Reminder', result.reminders, (reminder, link) => ({
      idempotencyKey: noticeKey(key, 'reminder', reminder.noticeId),
      isGuest: reminder.isGuest,
      kind: 'reminder',
      link,
      meeting: carried,
      organiser,
      to: reminder.email,
    }))
    return failed.length + result.unsettled
  }

  /** Tells the organiser what is due; answers how many e-mails nobody confirmed. */
  async function tellOrganiser(key: string, at: Temporal.Instant): Promise<number> {
    let notice = await timedNotices.tellOrganiser({ at, key })
    if (notice === null) return 0
    if (notice === 'unsettled') return 1
    let meeting = await meetingAt(key, at)
    let name = notice.kind === 'pick-date' ? 'Choosing a date' : 'Cancellation warning'
    let { failed } = await deliver(key, name, [notice.email], (email, link) => {
      let shared = { link, meeting: noticeMeetingOf(meeting, at), to: email.email }
      return notice.kind === 'pick-date'
        ? {
            ...shared,
            dates: carriedDates(meeting, at),
            idempotencyKey: noticeKey(key, 'pick-date', email.noticeId),
            kind: 'pick-date',
          }
        : {
            ...shared,
            cancelsOn: notice.cancelsOn.toString(),
            idempotencyKey: noticeKey(key, 'cancellation-warning', email.noticeId),
            kind: 'cancellation-warning',
          }
    })
    return failed.length
  }

  return async function remind(at) {
    let { organisers, voters } = await timedNotices.due(at)
    let skippedMeetings = 0
    let unconfirmed = 0

    async function each(keys: readonly string[], send: typeof remindVoters): Promise<void> {
      for (let key of keys) {
        try {
          unconfirmed += await send(key, at)
        } catch (error) {
          skippedMeetings += 1
          console.error(`[jobs] The reminders of meeting ${key} failed`, error)
          reportError(error, 'jobs')
        }
      }
    }

    await each(voters, remindVoters)
    await each(organisers, tellOrganiser)

    let problems = [
      ...(unconfirmed > 0 ? [`E-mails not confirmed: ${unconfirmed}`] : []),
      ...(skippedMeetings > 0 ? [`Meetings not reminded: ${skippedMeetings}`] : []),
    ]
    return {
      error: problems.length === 0 ? null : problems.join('. '),
      summary: writeReminderRun({ skippedMeetings, unconfirmed }),
    }
  }
}

function carriedDates(meeting: Meeting, at: Temporal.Instant): { end: string; start: string }[] {
  return datesToCome(meeting, at).map(({ endsAt, startsAt }) => ({
    end: endsAt.toString({ smallestUnit: 'minute' }),
    start: startsAt.toString({ smallestUnit: 'minute' }),
  }))
}
