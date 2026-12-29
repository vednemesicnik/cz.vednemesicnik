import { stamp } from '@vednemesicnik/server-kit/stamp.ts'

import { TIMEZONE } from '../domain/dates.ts'

/*
 * The times of an invoice between the domain, which has them as Prague's wall clock, and the
 * database, which keeps UTC instants. Days are kept as days, `2026-07-30`.
 */

/**
 * The stored form of a time on Prague's clock. The hour that passes twice in October is stored as
 * the first of the two and reads back as the same clock time.
 */
export function storedTime(time: Temporal.PlainDateTime): string {
  return stamp(time.toZonedDateTime(TIMEZONE).toInstant())
}

/** The time on Prague's clock from its stored form. */
export function timeFrom(stored: string): Temporal.PlainDateTime {
  return Temporal.Instant.from(stored).toZonedDateTimeISO(TIMEZONE).toPlainDateTime()
}

export function storedDay(day: Temporal.PlainDate | null): string | null {
  return day === null ? null : day.toString()
}

export function dayFrom(stored: string | null): Temporal.PlainDate | null {
  return stored === null ? null : Temporal.PlainDate.from(stored)
}
