import type { StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  atTime,
  clockTime,
  formatDate,
  formatDay,
  formatDayMonth,
  pragueYear,
} from '../prague-time.ts'
import type { Job } from './job.ts'
import type { JobRunRecord, JobState } from './job-run.ts'
import { type DailyWindow, isExact, isHourly, type JobSchedule } from './job-schedule.ts'

/**
 * The tag's line sits in a column of about 170 px. It may break between its parts, never inside
 * one: the preposition stays with its time, and _další kolem 9:30_ stays whole (`14d`). A word
 * joiner after a hyphen keeps _e-mail_ whole, which a no-break space alone does not.
 */
export function unbroken(text: string): string {
  return text.replaceAll(' ', NBSP).replaceAll('-', `-${WORD_JOINER}`)
}

const WORD_JOINER = String.fromCodePoint(0x2060)

/**
 * _v 9:00_ today, _14. 11. v 9:00_ on another day, with the year in another year. The preposition
 * stays with its time, in the tag's column and in a sentence alike (`14d`, `14e`).
 */
export function lastReportedAt(startedAt: Temporal.Instant, today: Temporal.Instant): string {
  let time = unbroken(atTime(startedAt))
  if (formatDay(startedAt, today) === 'dnes') return time
  let date =
    pragueYear(startedAt) === pragueYear(today) ? formatDayMonth(startedAt) : formatDate(startedAt)
  return `${date} ${time}`
}

/** _Poslední běh v 9:00_ today, _Poslední běh 14. 11. v 9:00_ on another day. */
export function lastRunText(startedAt: Temporal.Instant, today: Temporal.Instant): string {
  return `Poslední běh ${lastReportedAt(startedAt, today)}`
}

/**
 * _Poslední běh podle plánu v 9:00_, under _Neběží_: the time is the trigger's last run, so a
 * later run by hand, in the history, does not read as the reason for the tag (`8huj7wqi`).
 */
function scheduledRunText(startedAt: Temporal.Instant, today: Temporal.Instant): string {
  return `Poslední běh podle plánu ${lastReportedAt(startedAt, today)}`
}

export type JobTag = { detail?: string; label: string }

/**
 * The tone of each tag, as `14d`'s table colours it. _Neběží_ is `problem` like _S chybou_: it
 * stands under the rose banner, where grey would say nobody is waiting (`14i`).
 */
export const JOB_TONES: Record<JobState['kind'], StatusTone> = {
  failed: 'problem',
  never: 'neutral',
  ok: 'done',
  running: 'running',
  stopped: 'problem',
}

/**
 * _další se očekává zítra mezi 7:00 a 8:00_, or without _zítra_ after midnight (`14d`). It may
 * break only before _mezi_, so each part stays whole.
 */
function windowNextText(
  window: DailyWindow,
  next: Temporal.Instant,
  today: Temporal.Instant,
): string {
  let isTomorrow = formatDay(next, today) !== 'dnes'
  let expected = unbroken(isTomorrow ? 'další se očekává zítra' : 'další se očekává')
  return `${expected} ${unbroken(`mezi ${window.fromHour}:00 a ${window.toHour}:00`)}`
}

/** _mezi 12:00 a 13:00_: the hour Google picks the minute in, whole on its line (`14d`). */
export function hourWindowText(next: Temporal.Instant): string {
  let end = next.add({ hours: 1 })
  return unbroken(`mezi ${clockTime(next)} a ${clockTime(end)}`)
}

/** _zítra ve 3:00_, or _ve 3:00_ when it is today: the next run of a job with exact times. */
function exactNextText(next: Temporal.Instant, today: Temporal.Instant): string {
  return unbroken(formatDay(next, today) === 'dnes' ? atTime(next) : `zítra ${atTime(next)}`)
}

/** _zítřek ve 3:00_, or _3:00_ when it is today, after _naplánovaný na_ (the copywriter's `e02sd7h6`). */
export function exactPlanText(next: Temporal.Instant, today: Temporal.Instant): string {
  return unbroken(formatDay(next, today) === 'dnes' ? clockTime(next) : `zítřek ${atTime(next)}`)
}

/** The next run, after _další_: how it is said follows from how exactly it is known (`14d`). */
function nextRunText(
  next: Temporal.Instant,
  today: Temporal.Instant,
  schedule: JobSchedule | undefined,
): string {
  if (schedule === undefined) return unbroken(`další kolem ${clockTime(next)}`)
  if (isExact(schedule)) return unbroken(`další ${exactNextText(next, today)}`)
  if (isHourly(schedule)) return `další ${hourWindowText(next)}`
  return windowNextText(schedule, next, today)
}

/** What a failed run adds to its tag, in the job's own words (`14d`), or `null`. */
export function tagNote(job: Job, latest: JobRunRecord | null): string | null {
  return latest === null ? null : (job.failureNote?.(latest) ?? null)
}

/** The tag and its line, as `14d`'s table defines each. */
export function jobTag(
  state: JobState,
  today: Temporal.Instant,
  job?: Job,
  latest?: JobRunRecord | null,
): JobTag {
  switch (state.kind) {
    case 'never':
      return { label: 'Zatím se neohlásila' }
    case 'stopped':
      return { detail: scheduledRunText(state.lastStartedAt, today), label: 'Neběží' }
    case 'running':
      return { detail: `spuštěno ${unbroken(atTime(state.startedAt))}`, label: 'Běží' }
    case 'failed': {
      let last = lastRunText(state.lastStartedAt, today)
      let note = job === undefined ? null : tagNote(job, latest ?? null)
      return {
        detail: note === null ? last : `${last}${NBSP}· ${unbroken(note)}`,
        label: tied`S chybou`,
      }
    }
    case 'ok': {
      let last = lastRunText(state.lastStartedAt, today)
      if (state.next === null) return { detail: last, label: tied`V pořádku` }
      let next = nextRunText(state.next, today, job?.schedule)
      return { detail: `${last}${NBSP}· ${next}`, label: tied`V pořádku` }
    }
  }
}
