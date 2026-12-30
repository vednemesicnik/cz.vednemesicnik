/* A day of an invoice as the database keeps it, `2026-07-30`: a day and never an instant. */

export function storedDay(day: Temporal.PlainDate | null): string | null {
  return day === null ? null : day.toString()
}

export function dayFrom(stored: string | null): Temporal.PlainDate | null {
  return stored === null ? null : Temporal.PlainDate.from(stored)
}
