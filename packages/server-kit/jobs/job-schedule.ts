import { inPrague, TIME_ZONE } from '../prague-time.ts'

/**
 * When an app starts a job itself: every day at `hour`, every hour when there is none, or at every
 * multiple of `every` hours or minutes from midnight (0:00, 3:00 … 21:00), or from `offset` minutes past
 * it (0:10, 0:40 … 23:40). The times are Prague's wall clock.
 *
 * `madeUpWithin` is how long after its time a missed or interrupted run is still worth making up
 * for; past it the job waits for its next time. Without it a run is made up for however late.
 */
export type ExactTimes = { madeUpWithin?: Temporal.Duration } & (
  | { hour?: number; minute: number }
  | RepeatedTimes
)

/**
 * The hours divide the day and miss 2:00, which comes twice on the night the clocks go back and not at all
 * on the night they go forward. The minutes divide the hour, and `offset`, always less than `every`, keeps a
 * job off the minutes another one runs at.
 */
export type RepeatedTimes =
  | { every: 3 | 4 | 6 | 8 | 12; unit: 'hour' }
  | { every: 5 | 10 | 15 | 20 | 30; offset?: number; unit: 'minute' }

export function isRepeated(times: ExactTimes): times is ExactTimes & RepeatedTimes {
  return 'every' in times
}

/** How far apart the job's times are, as each run records it. */
export function intervalMinutesOf(times: ExactTimes): number {
  if (isRepeated(times)) return times.unit === 'hour' ? times.every * 60 : times.every
  return times.hour === undefined ? 60 : 24 * 60
}

/** The instant a daily time falls on that day; one the spring change skips moves past the gap. */
function dailyTimeOn(date: Temporal.PlainDate, hour: number, minute: number): Temporal.Instant {
  return date
    .toZonedDateTime({ plainTime: Temporal.PlainTime.from({ hour, minute }), timeZone: TIME_ZONE })
    .toInstant()
}

/** The last of the job's times that has come, the moment itself included. */
export function latestTime(times: ExactTimes, now: Temporal.Instant): Temporal.Instant {
  if (isRepeated(times)) {
    let offset = times.unit === 'minute' ? (times.offset ?? 0) : 0
    return inPrague(now.subtract({ minutes: offset }))
      .round({
        roundingIncrement: times.every,
        roundingMode: 'floor',
        smallestUnit: times.unit,
      })
      .toInstant()
      .add({ minutes: offset })
  }
  let { hour, minute } = times
  if (hour === undefined) {
    let inThisHour = inPrague(now).round({ roundingMode: 'floor', smallestUnit: 'hour' })
    let time = inThisHour.add({ minutes: minute }).toInstant()
    return Temporal.Instant.compare(time, now) <= 0 ? time : time.subtract({ hours: 1 })
  }
  let day = inPrague(now).toPlainDate()
  let time = dailyTimeOn(day, hour, minute)
  return Temporal.Instant.compare(time, now) <= 0
    ? time
    : dailyTimeOn(day.subtract({ days: 1 }), hour, minute)
}

/** Whether a run the job missed at `time` is no longer made up for. */
export function isPastMakingUp(
  { madeUpWithin }: ExactTimes,
  time: Temporal.Instant,
  now: Temporal.Instant,
): boolean {
  return madeUpWithin !== undefined && Temporal.Instant.compare(now, time.add(madeUpWithin)) > 0
}

/** The first of the job's times after the moment. */
export function nextTime(times: ExactTimes, after: Temporal.Instant): Temporal.Instant {
  let latest = latestTime(times, after)
  if (isRepeated(times)) {
    /* Minutes run through the hour the autumn change repeats; hours keep to the clock, so 3:00 stays
       3:00 on a day of 23 or 25 hours. */
    if (times.unit === 'minute') return latest.add({ minutes: times.every })
    return inPrague(latest)
      .toPlainDateTime()
      .add({ hours: times.every })
      .toZonedDateTime(TIME_ZONE)
      .toInstant()
  }
  if (times.hour === undefined) return latest.add({ hours: 1 })
  return dailyTimeOn(inPrague(latest).toPlainDate().add({ days: 1 }), times.hour, times.minute)
}
