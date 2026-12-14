import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { describe, it } from 'remix/test'

import { jobByKey } from './jobs.ts'
import { type ReminderRun, writeReminderRun } from './reminder-run.ts'

function failed(reminders: ReminderRun | null): JobRunRecord {
  let startedAt = Temporal.Instant.from('2026-12-14T07:00:00Z')
  return {
    error: 'E-mails not confirmed',
    finishedAt: startedAt,
    intervalMinutes: 1440,
    outcome: 'failed',
    startedAt,
    startedBy: null,
    summary: reminders === null ? null : writeReminderRun(reminders),
  }
}

/** The words with ordinary spaces. */
function plain(text: string | null | undefined): string | null {
  return text?.replaceAll(' ', ' ') ?? null
}

describe('what Úlohy na pozadí says of the reminders', () => {
  let job = jobByKey('reminders')!
  let next = 'Další běh je naplánovaný na zítřek v 8:00.'
  let generic = `${job.failedCallout} ${next}`
  let calloutOf = (run: JobRunRecord) => plain(job.failedCalloutOf?.(run, generic, true)?.text)

  it('counts the e-mails nobody confirmed and says until when a run by hand helps', () => {
    let one = failed({ skippedMeetings: 0, unconfirmed: 1 })
    assert.equal(plain(job.runEvent?.(one)), 'U 1 e-mailu se nepodařilo potvrdit odeslání')
    assert.equal(plain(job.failureNote?.(one)), '1 e-mail bez potvrzení')
    assert.equal(
      calloutOf(one),
      `U 1 e-mailu se nepodařilo potvrdit odeslání. Pokud je ještě pondělí 14. prosince, zvolte Spustit teď. ${next}`,
    )
    let two = failed({ skippedMeetings: 0, unconfirmed: 2 })
    assert.equal(plain(job.runEvent?.(two)), 'U 2 e-mailů se nepodařilo potvrdit odeslání')
    assert.equal(plain(job.failureNote?.(two)), '2 e-maily bez potvrzení')
  })

  it('says only that it failed when a meeting was left out or the run threw', () => {
    for (let run of [failed({ skippedMeetings: 1, unconfirmed: 1 }), failed(null)]) {
      assert.equal(job.runEvent?.(run), null)
      assert.equal(calloutOf(run), plain(generic))
    }
  })
})
