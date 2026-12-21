import type { Database } from 'remix/data-table'

import { invitees, meetings } from './schema.generated.ts'
import { type Slot, slotsOf } from './slots.server.ts'

/**
 * What the jobs read of a meeting inside their transaction to decide whether its time has come
 * (`domain/abandonment.ts`), and whom they tell of it.
 */
export type TimedMeeting = {
  deadline: Temporal.PlainDate
  durationMinutes: number
  /** The organiser's own row among the invitees. */
  inviteeId: string
  organiser: string
  slots: Slot[]
}

export async function readTimedMeeting(
  database: Database,
  key: string,
): Promise<TimedMeeting | null> {
  let meeting = await database.find(meetings, { key })
  if (meeting === null) return null
  let organiser = await database.findOne(invitees, {
    where: { email: meeting.organiser_email, meeting_key: key },
  })
  if (organiser === null) return null
  return {
    deadline: Temporal.PlainDate.from(meeting.deadline),
    durationMinutes: meeting.duration_minutes,
    inviteeId: organiser.id,
    organiser: meeting.organiser_email,
    slots: await slotsOf(database, key),
  }
}
