import { atClock } from '@vednemesicnik/ui/public/typography.ts'

import { type HourlyWindows, isExact, isHourly, type JobSchedule } from './job-schedule.ts'

/** `3:00`: a daily time, as the schedule writes it. */
function dailyClock({ hour, minute }: { hour: number; minute: number }): string {
  return `${hour}:${String(minute).padStart(2, '0')}`
}

/**
 * The _Kdy_ column, from the job's schedule or the interval it last reported. The interval is a
 * rhythm, not a promise: Google picks the minute (`14d`).
 */
export function scheduleText(intervalMinutes: number, schedule?: JobSchedule): string {
  if (schedule !== undefined) {
    if (isHourly(schedule)) return `každé ${schedule.everyHours} h od ${schedule.fromHour}:00`
    if (!isExact(schedule)) return `denně ${schedule.fromHour}:00–${schedule.toHour}:00`
    let { hour, minute } = schedule
    return hour === undefined ? 'každou hodinu' : `denně ${dailyClock({ hour, minute })}`
  }
  if (intervalMinutes === 1) return 'každou minutu'
  if (intervalMinutes === 60) return 'každou hodinu'
  if (intervalMinutes % 60 === 0) return `každých ${intervalMinutes / 60} h`
  return `každých ${intervalMinutes} min`
}

/** _každé 3 hodiny_, in words where the column has _každé 3 h od 0:00_ (`0a92jylv`). */
function everyHoursText({ everyHours: hours }: HourlyWindows): string {
  if (hours === 1) return 'každou hodinu'
  if (hours <= 4) return `každé ${hours} hodiny`
  return `každých ${hours} hodin`
}

/** How often the job should run, after _Úloha má běžet_: _každé 3 hodiny_, _každý den ve 3:00_. */
export function rhythmText(intervalMinutes: number, schedule?: JobSchedule): string {
  if (schedule !== undefined && isHourly(schedule)) return everyHoursText(schedule)
  if (schedule !== undefined && isExact(schedule) && schedule.hour !== undefined) {
    let { hour, minute } = schedule
    return `každý den ${atClock(hour, dailyClock({ hour, minute }))}`
  }
  return scheduleText(intervalMinutes, schedule)
}
