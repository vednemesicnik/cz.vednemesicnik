import { createAction } from 'remix/router'

import { editableOf } from '../../domain/meeting-edit.ts'
import { durationOf, readMeetingForm } from '../../domain/meeting-form.ts'
import { now } from '../../domain/time.ts'
import { requireUserInBackground } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { AvailabilityAt } from './date-availability.ts'
import type { MeetingAccess } from './meeting-access.tsx'

/**
 * Who is free at the dates of _Upravit schůzku_ (`14f`): its organiser's alone, while the meeting
 * votes. Only the dates are read from what was sent; the people are the meeting's, and so is the
 * length once somebody has voted, which locks it.
 */
export function createMeetingAvailabilityAction({
  availabilityAt,
  meetingAt,
}: {
  availabilityAt: AvailabilityAt
  meetingAt: MeetingAccess['meetingAt']
}) {
  return createAction(routes.meetings.availability, {
    middleware: [requireUserInBackground()],
    async handler(context) {
      let meeting = await meetingAt(context.params.key)
      if (meeting === null) return new Response('Not Found', { status: 404 })
      if (meeting.organiser !== context.auth.identity.email) {
        return new Response('Forbidden', { status: 403 })
      }
      if (meeting.state !== 'voting') return new Response('Conflict', { status: 409 })

      let values = readMeetingForm(context.get(FormData))
      let members = meeting.invitees.filter((invitee) => invitee.kind === 'domain')
      return availabilityAt({
        at: now(),
        durationMinutes: editableOf(meeting).hasVotes
          ? meeting.durationMinutes
          : durationOf(values),
        members: members.map((invitee) => invitee.email),
        others: meeting.invitees.length - members.length,
        rows: values.slots,
      })
    },
  })
}
