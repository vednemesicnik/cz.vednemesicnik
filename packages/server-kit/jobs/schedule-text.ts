import { atClock } from '@vednemesicnik/ui/public/typography.ts'

import { type ExactTimes, isRepeated } from './job-schedule.ts'

/** `3:00`: a daily time, as the schedule writes it. */
function dailyClock({ hour, minute }: { hour: number; minute: number }): string {
  return `${hour}:${String(minute).padStart(2, '0')}`
}

/** _každé 3_, _každých 6_: the form follows the number. */
function every(count: number): string {
  return `${count <= 4 ? 'každé' : 'každých'} ${count}`
}

/**
 * The _Kdy_ column, from the job's schedule or the interval it last reported. The interval is a
 * rhythm, not a promise: Google picks the minute (`14d`).
 */
export function scheduleText(intervalMinutes: number, schedule?: ExactTimes): string {
  if (schedule !== undefined && !isRepeated(schedule)) {
    let { hour, minute } = schedule
    return hour === undefined ? 'každou hodinu' : `denně ${dailyClock({ hour, minute })}`
  }
  if (schedule !== undefined && schedule.unit === 'hour') {
    return `${every(schedule.every)} h od 0:00`
  }
  if (intervalMinutes === 1) return 'každou minutu'
  if (intervalMinutes === 60) return 'každou hodinu'
  if (intervalMinutes % 60 === 0) return `každých ${intervalMinutes / 60} h`
  return `každých ${intervalMinutes} min`
}

/** How often the job should run, after _Úloha má běžet_: _každé 3 hodiny_, _každý den ve 3:00_. */
export function rhythmText(intervalMinutes: number, schedule?: ExactTimes): string {
  if (schedule === undefined) return scheduleText(intervalMinutes)
  if (isRepeated(schedule)) {
    /* In words where the column has _každé 3 h od 0:00_ (`0a92jylv`). */
    if (schedule.unit === 'hour') {
      return `${every(schedule.every)} ${schedule.every <= 4 ? 'hodiny' : 'hodin'}`
    }
  } else if (schedule.hour !== undefined) {
    let { hour, minute } = schedule
    return `každý den ${atClock(hour, dailyClock({ hour, minute }))}`
  }
  return scheduleText(intervalMinutes, schedule)
}
