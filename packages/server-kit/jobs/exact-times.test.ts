import * as assert from '../assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { failedCalloutText, stoppedCalloutText } from './job-callout.ts'
import type { JobRunRecord } from './job-run.ts'
import { jobTag } from './job-tag.ts'
import { type Job, isJobInBanner, stateOfJob } from './job.ts'
import { rhythmText, scheduleText } from './schedule-text.ts'

const NIGHTLY: Job = {
  failedCallout: 'Úloha skončila s chybou.',
  failedEvent: 'Skončila s chybou',
  failingBanner: 'Nic se nemaže.',
  key: 'nightly',
  name: 'Noční úloha',
  schedule: { hour: 3, minute: 0 },
  summary: 'maže',
}
const HOURLY: Job = { ...NIGHTLY, key: 'hourly', schedule: { minute: 0 } }
const EVERY_THREE_HOURS: Job = { ...NIGHTLY, key: 'three', schedule: { every: 3, unit: 'hour' } }

/** A run the app started by the schedule, over after a second. */
function run(startedAt: Temporal.Instant, outcome: 'failed' | 'ok' = 'ok'): JobRunRecord {
  return {
    error: null,
    finishedAt: startedAt.add({ seconds: 1 }),
    intervalMinutes: 1440,
    outcome,
    startedAt,
    summary: null,
  }
}

const plain = (text: string | null | undefined) => (text ?? '').replaceAll(NBSP, ' ')

/* 3:00:20 on 14 December in Prague. */
const NIGHT = Temporal.Instant.from('2026-12-14T02:00:20Z')
const MORNING = Temporal.Instant.from('2026-12-14T08:00:00Z')

describe('a job with exact times', () => {
  it('writes its schedule exactly', () => {
    assert.equal(scheduleText(1440, NIGHTLY.schedule), 'denně 3:00')
    assert.equal(scheduleText(60, HOURLY.schedule), 'každou hodinu')
  })

  it('names the next run by its time, with zítra while it is tomorrow', () => {
    let detail = (job: Job, latest: JobRunRecord, today: Temporal.Instant) =>
      plain(jobTag(stateOfJob(job, latest, today), today, job, latest).detail)
    assert.equal(detail(NIGHTLY, run(NIGHT), MORNING), 'Poslední běh ve 3:00 · další zítra ve 3:00')
    assert.equal(
      detail(NIGHTLY, run(NIGHT), Temporal.Instant.from('2026-12-15T00:30:00Z')),
      'Poslední běh 14. 12. ve 3:00 · další ve 3:00',
    )
    assert.equal(detail(HOURLY, run(MORNING), MORNING), 'Poslední běh v 9:00 · další v 10:00')
    // Past its time and not started yet: nothing is promised.
    assert.equal(
      detail(NIGHTLY, run(NIGHT), Temporal.Instant.from('2026-12-15T02:00:30Z')),
      'Poslední běh 14. 12. ve 3:00',
    )
  })

  it('is Neběží once the second missed time has passed', () => {
    let second = Temporal.Instant.from('2026-12-16T02:00:00Z')
    assert.equal(stateOfJob(NIGHTLY, run(NIGHT), second.add({ minutes: 5 })).kind, 'ok')
    let past = second.add({ minutes: 6 })
    let state = stateOfJob(NIGHTLY, run(NIGHT), past)
    assert.equal(state.kind, 'stopped')
    assert.equal(isJobInBanner(NIGHTLY, [run(NIGHT)], past), true)
    assert.equal(
      plain(stoppedCalloutText(state, 1440, past, NIGHTLY)),
      'Úloha má běžet každý den ve 3:00. Z běhu podle plánu se naposledy ohlásila 14. 12. ve 3:00. Příčinu aplikace nezná.',
    )
  })

  it('promises the next run after a failed one', () => {
    let state = stateOfJob(NIGHTLY, run(NIGHT, 'failed'), MORNING)
    assert.equal(
      plain(failedCalloutText(NIGHTLY, state, MORNING)),
      'Úloha skončila s chybou. Další běh je naplánovaný na zítřek ve 3:00. Pokud se to opakuje, obraťte se na toho, kdo má úlohu na starosti.',
    )
  })
})

describe('a job every few hours or minutes', () => {
  it('writes how often it runs, in the form the number takes', () => {
    assert.equal(scheduleText(180, { every: 3, unit: 'hour' }), 'každé 3 h od 0:00')
    assert.equal(scheduleText(360, { every: 6, unit: 'hour' }), 'každých 6 h od 0:00')
    assert.equal(scheduleText(30, { every: 30, unit: 'minute' }), 'každých 30 min')
    assert.equal(rhythmText(180, { every: 3, unit: 'hour' }), 'každé 3 hodiny')
    assert.equal(rhythmText(360, { every: 6, unit: 'hour' }), 'každých 6 hodin')
    assert.equal(rhythmText(30, { every: 30, unit: 'minute' }), 'každých 30 min')
  })

  it('promises the next time, also one tomorrow', () => {
    // 9:00:20 and 21:00:20 in Prague.
    let morning = run(Temporal.Instant.from('2026-12-14T08:00:20Z'))
    let evening = run(Temporal.Instant.from('2026-12-14T20:00:20Z'))
    let detail = (latest: JobRunRecord) => {
      let today = latest.startedAt.add({ minutes: 10 })
      let state = stateOfJob(EVERY_THREE_HOURS, latest, today)
      return plain(jobTag(state, today, EVERY_THREE_HOURS, latest).detail)
    }
    assert.equal(detail(morning), 'Poslední běh v 9:00 · další ve 12:00')
    assert.equal(detail(evening), 'Poslední běh ve 21:00 · další zítra v 0:00')
  })

  it('is Neběží once the second missed time has passed', () => {
    let latest = run(Temporal.Instant.from('2026-12-14T08:00:20Z'))
    let second = Temporal.Instant.from('2026-12-14T14:00:00Z')
    assert.equal(stateOfJob(EVERY_THREE_HOURS, latest, second.add({ minutes: 5 })).kind, 'ok')
    assert.equal(stateOfJob(EVERY_THREE_HOURS, latest, second.add({ minutes: 6 })).kind, 'stopped')
  })
})
