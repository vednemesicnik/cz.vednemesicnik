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

/** The _Kdy_ column (`14d`). */
export function scheduleText(schedule: ExactTimes): string {
  if (!isRepeated(schedule)) {
    let { hour, minute } = schedule
    return hour === undefined ? 'každou hodinu' : `denně ${dailyClock({ hour, minute })}`
  }
  if (schedule.unit === 'hour') return `${every(schedule.every)} h od 0:00`
  return `každých ${schedule.every} min`
}

/** How often the job should run, after _Úloha má běžet_: _každé 3 hodiny_, _každý den ve 3:00_. */
export function rhythmText(schedule: ExactTimes): string {
  if (isRepeated(schedule)) {
    /* In words where the column has _každé 3 h od 0:00_ (`0a92jylv`). */
    if (schedule.unit === 'hour') {
      return `${every(schedule.every)} ${schedule.every <= 4 ? 'hodiny' : 'hodin'}`
    }
  } else if (schedule.hour !== undefined) {
    let { hour, minute } = schedule
    return `každý den ${atClock(hour, dailyClock({ hour, minute }))}`
  }
  return scheduleText(schedule)
}
