import { inPrague, TIME_ZONE } from '../prague-time.ts'

/**
 * A job that runs once a day and whose trigger Google fires at a minute it picks within an hour
 * of Prague time (`atHour`, `14d`), as the proofreaders' digest does between 7 and 8.
 */
export type DailyWindow = { fromHour: number; toHour: number }

/**
 * A job whose triggers fire every few hours from an hour of Prague time, one daily `atHour`
 * trigger for each of 0:00, 3:00 … 21:00, each run at a minute Google picks within its hour
 * (`14d`, _každé 3 h od 0:00_), as the comment digest does. `everyHours(3)` would not do: it
 * cannot be told to start at 0:00. Each such hour is a window, one hour long.
 */
export type HourlyWindows = { everyHours: number; fromHour: number }

/**
 * A job the app itself starts, at a minute it keeps: every day at `hour`, or every hour when there
 * is none. The times are Prague's wall clock.
 *
 * `madeUpWithin` is how long after its time a missed or interrupted run is still worth making up
 * for; past it the job waits for its next time. Without it a run is made up for however late.
 */
export type ExactTimes = { hour?: number; madeUpWithin?: Temporal.Duration; minute: number }

/** How a job's schedule is known when not from its reported interval. */
export type JobSchedule = DailyWindow | ExactTimes | HourlyWindows

export function isHourly(schedule: JobSchedule): schedule is HourlyWindows {
  return 'everyHours' in schedule
}

export function isExact(schedule: JobSchedule): schedule is ExactTimes {
  return 'minute' in schedule
}

/** The first window that starts after the moment, and where it ends. */
export function nextWindow(
  window: DailyWindow,
  after: Temporal.Instant,
): { end: Temporal.Instant; start: Temporal.Instant } {
  let day = inPrague(after).toPlainDate()
  let startOn = (date: Temporal.PlainDate) =>
    date
      .toZonedDateTime({
        plainTime: Temporal.PlainTime.from({ hour: window.fromHour }),
        timeZone: TIME_ZONE,
      })
      .toInstant()
  let start = startOn(day)
  if (Temporal.Instant.compare(start, after) <= 0) start = startOn(day.add({ days: 1 }))
  return { end: start.add({ hours: window.toHour - window.fromHour }), start }
}

/** The first of the hourly windows that starts after the moment, and where it ends. */
export function nextHourlyWindow(
  windows: HourlyWindows,
  after: Temporal.Instant,
): { end: Temporal.Instant; start: Temporal.Instant } {
  let day = inPrague(after).toPlainDate()
  for (let offset = 0; ; offset += 1) {
    let date = day.add({ days: offset })
    for (let hour = windows.fromHour; hour < 24; hour += windows.everyHours) {
      let start = date
        .toZonedDateTime({ plainTime: Temporal.PlainTime.from({ hour }), timeZone: TIME_ZONE })
        .toInstant()
      if (Temporal.Instant.compare(start, after) > 0) return { end: start.add({ hours: 1 }), start }
    }
  }
}

/** The instant a daily time falls on that day; one the spring change skips moves past the gap. */
function dailyTimeOn(date: Temporal.PlainDate, hour: number, minute: number): Temporal.Instant {
  return date
    .toZonedDateTime({ plainTime: Temporal.PlainTime.from({ hour, minute }), timeZone: TIME_ZONE })
    .toInstant()
}

/** The last of the job's times that has come, the moment itself included. */
export function latestTime(times: ExactTimes, now: Temporal.Instant): Temporal.Instant {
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
  if (times.hour === undefined) return latest.add({ hours: 1 })
  return dailyTimeOn(inPrague(latest).toPlainDate().add({ days: 1 }), times.hour, times.minute)
}
