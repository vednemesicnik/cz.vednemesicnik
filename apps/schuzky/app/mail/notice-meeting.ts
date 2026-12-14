import type { Meeting } from '../data/meetings.server.ts'
import { datesToCome } from '../domain/cancellation.ts'
import type { NoticeMeeting } from './send-notice.server.ts'

/** A meeting as an e-mail that leaves at `at` carries it. */
export function noticeMeetingOf(meeting: Meeting, at: Temporal.Instant): NoticeMeeting {
  return {
    deadline: meeting.deadline.toString(),
    durationMinutes: meeting.durationMinutes,
    key: meeting.key,
    slots: datesToCome(meeting, at).map(({ startsAt }) =>
      startsAt.toString({ smallestUnit: 'minute' }),
    ),
    title: meeting.title,
  }
}
