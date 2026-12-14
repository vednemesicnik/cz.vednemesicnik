import type { Meeting } from '../data/meetings.server.ts'
import { datesToCome } from '../domain/cancellation.ts'
import type { NoticeMeeting } from './send-notice.server.ts'

/** A meeting as an e-mail that leaves at `at` carries it. */
export function noticeMeetingOf(meeting: Meeting, at: Temporal.Instant): NoticeMeeting {
  return {
    deadline: meeting.deadline.toString(),
    description: meeting.description,
    durationMinutes: meeting.durationMinutes,
    hasMeet: meeting.hasMeet,
    key: meeting.key,
    place: meeting.place,
    slots: datesToCome(meeting, at).map(({ startsAt }) =>
      startsAt.toString({ smallestUnit: 'minute' }),
    ),
    timeZone: 'Europe/Prague',
    title: meeting.title,
  }
}
