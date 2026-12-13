import type { FreeBusy } from '../../calendar/free-busy.server.ts'
import { slotPeriod } from '../../domain/estimate.ts'
import { type MeetingFormValues, rowStart } from '../../domain/meeting-form.ts'
import type { AvailabilityAnswer } from '../../domain/public/date-availability.ts'
import { pragueInstant } from '../../domain/time.ts'

/**
 * The most dates one question is answered for, far more than a meeting proposes: without it one
 * request could map a colleague's whole calendar. Later rows have no answer.
 */
export const MAX_ASKED_DATES = 30

export type AvailabilityAt = ReturnType<typeof createAvailabilityAt>

/**
 * What the invitees' calendars say of the dates a form holds, as the JSON its rows read. Who may
 * ask, and about whom, is the action's to decide before it.
 */
export function createAvailabilityAt({ freeBusy }: { freeBusy: Pick<FreeBusy, 'at'> }) {
  return async function availabilityAt({
    at,
    durationMinutes,
    members,
    others,
    rows,
  }: {
    at: Temporal.Instant
    /** `null` while the form holds no length it would take, which leaves no date to ask about. */
    durationMinutes: number | null
    /** The addresses on the domain, whose calendars are asked. */
    members: readonly string[]
    /** How many more are invited, whose calendars never are. */
    others: number
    rows: MeetingFormValues['slots']
  }): Promise<Response> {
    let distinct = new Map(rows.map((row) => [`${row.day}T${row.time}`, row]))
    let dates = [...distinct.values()].slice(0, MAX_ASKED_DATES).flatMap((row) => {
      let start = rowStart(row)
      if (start === null || durationMinutes === null) return []
      if (Temporal.Instant.compare(pragueInstant(start), at) <= 0) return []
      return [{ period: slotPeriod(start, durationMinutes), row }]
    })

    let { availability, silent } =
      dates.length === 0
        ? { availability: new Map(), silent: new Set() }
        : await freeBusy.at(
            members,
            dates.map((date) => date.period),
          )
    let answer: AvailabilityAnswer = {
      dates: dates.map(({ row }, index) => {
        let who = (said: string) =>
          members.filter((email) => (availability.get(email)?.[index] ?? 'unknown') === said)
        return {
          busy: who('busy'),
          day: row.day,
          free: who('free').length,
          time: row.time,
          unknown: who('unknown').length + others,
        }
      }),
      isSilent: silent.size > 0,
    }
    return new Response(JSON.stringify(answer), {
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' },
    })
  }
}
