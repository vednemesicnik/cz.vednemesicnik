import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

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
  slots: { id: string; startsAt: Temporal.PlainDateTime }[]
}

export async function readTimedMeeting(db: Database, key: string): Promise<TimedMeeting | null> {
  let found = await db.exec(
    sql`SELECT meetings.deadline, meetings.duration_minutes, meetings.organiser_email,
        invitees.id AS invitee_id
      FROM meetings JOIN invitees
        ON invitees.meeting_key = meetings.key AND invitees.email = meetings.organiser_email
      WHERE meetings.key = ${key}`,
  )
  let row = found.rows?.[0]
  if (row === undefined) return null
  let slots = await db.exec(
    sql`SELECT id, starts_at FROM slots WHERE meeting_key = ${key} ORDER BY starts_at, rowid`,
  )
  return {
    deadline: Temporal.PlainDate.from(String(row['deadline'])),
    durationMinutes: Number(row['duration_minutes']),
    inviteeId: String(row['invitee_id']),
    organiser: String(row['organiser_email']),
    slots: (slots.rows ?? []).map((slot) => ({
      id: String(slot['id']),
      startsAt: Temporal.PlainDateTime.from(String(slot['starts_at'])),
    })),
  }
}
