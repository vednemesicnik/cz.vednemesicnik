import type { Meeting } from '../../data/meetings.server.ts'
import type { NoticeMeeting } from '../../mail/send-notice.server.ts'

/** A meeting as an e-mail carries it. */
export function noticeMeetingOf(meeting: Meeting): NoticeMeeting {
  return {
    deadline: meeting.deadline.toString(),
    description: meeting.description,
    durationMinutes: meeting.durationMinutes,
    hasMeet: meeting.hasMeet,
    key: meeting.key,
    place: meeting.place,
    slots: meeting.slots.map((slot) => slot.startsAt.toString({ smallestUnit: 'minute' })),
    timeZone: 'Europe/Prague',
    title: meeting.title,
  }
}
