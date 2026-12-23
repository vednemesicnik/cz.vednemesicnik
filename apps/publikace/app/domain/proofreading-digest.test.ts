import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { testRowId } from '../test-row-id.ts'
import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { stoppedCalloutText } from '@vednemesicnik/server-kit/jobs/job-callout.ts'
import { isJobInBanner, stateOfJob } from '@vednemesicnik/server-kit/jobs/job.ts'
import { jobByKey } from './jobs.ts'
import { jobTag } from '@vednemesicnik/server-kit/jobs/job-tag.ts'
import { scheduleText } from '@vednemesicnik/server-kit/jobs/schedule-text.ts'
import {
  type DigestCandidate,
  digestOf,
  digestRunEvent,
  isDigestAlarm,
  PROOFREADING_DIGEST_JOB,
  readDigestRun,
  writeDigestRun,
} from './proofreading-digest.ts'

/* 20 November 2026, Prague is UTC+1. */
const MONDAY = Temporal.Instant.from('2026-11-16T09:00:00Z')
const THURSDAY = Temporal.Instant.from('2026-11-19T15:00:00Z')
const DIGEST = Temporal.Instant.from('2026-11-20T06:12:00Z')
const AFTER = Temporal.Instant.from('2026-11-20T09:00:00Z')

function candidate(id: number, extra: Partial<DigestCandidate> = {}): DigestCandidate {
  return {
    announcedAt: null,
    authors: ['Tereza Vlková'],
    cancelledAt: null,
    handedOverAt: THURSDAY,
    id: testRowId(id),
    issueName: 'VDM_2026_5',
    name: `Článek ${id}`,
    ...extra,
  }
}

const ids = (list: readonly DigestCandidate[]) => list.map((each) => each.id)

describe('the morning digest (12n)', () => {
  it('sends nothing when only waiting articles are left, and nothing with nothing at all', () => {
    assert.equal(digestOf([]), null)
    assert.equal(digestOf([candidate(1, { announcedAt: DIGEST, handedOverAt: MONDAY })]), null)
  })

  it('puts a new handover first, with what still waits beside it, the oldest first', () => {
    let digest = digestOf([
      candidate(1),
      candidate(2, { announcedAt: DIGEST, handedOverAt: THURSDAY }),
      candidate(3, { announcedAt: DIGEST, handedOverAt: MONDAY }),
    ])
    assert.deepEqual(ids(digest?.handedOver ?? []), [testRowId(1)])
    assert.deepEqual(ids(digest?.waiting ?? []), [testRowId(3), testRowId(2)])
    assert.deepEqual(ids(digest?.cancelled ?? []), [])
  })

  it('tells of a cancellation only once a digest had told of the handover', () => {
    let told = candidate(1, { announcedAt: DIGEST, cancelledAt: AFTER })
    assert.deepEqual(ids(digestOf([told])?.cancelled ?? []), [testRowId(1)])
    assert.equal(digestOf([candidate(2, { cancelledAt: AFTER })]), null)
  })

  it('takes a handover newer than the announcement for a new one, with its new date', () => {
    let again = candidate(1, { announcedAt: DIGEST, handedOverAt: AFTER })
    assert.deepEqual(ids(digestOf([again])?.handedOver ?? []), [testRowId(1)])
  })
})

describe('a run of the digest job (14e)', () => {
  it('keeps what came of it, and reads back only what it wrote', () => {
    let sent = { cancelled: 1, handedOver: 2, kind: 'sent', waiting: 3 } as const
    assert.deepEqual(readDigestRun(writeDigestRun(sent)), sent)
    assert.deepEqual(readDigestRun('{"kind":"no-address"}'), { kind: 'no-address' })
    assert.equal(readDigestRun('not json'), null)
    assert.equal(readDigestRun(null), null)
  })

  it('says each count only when it is not zero, under fixed labels', () => {
    assert.equal(
      digestRunEvent({ cancelled: 1, handedOver: 2, kind: 'sent', waiting: 3 }),
      'Přehled odeslán. Nová předání: 2 · zrušená předání: 1 · čekající články: 3.',
    )
    assert.equal(
      digestRunEvent({ cancelled: 1, handedOver: 0, kind: 'sent', waiting: 0 }),
      'Přehled odeslán. Zrušená předání: 1.',
    )
    assert.equal(
      digestRunEvent({ kind: 'nothing' }),
      'Bez nových nebo zrušených předání k oznámení.',
    )
  })
})

function run(startedAt: Temporal.Instant, summary: string, isOk: boolean): JobRunRecord {
  return {
    error: null,
    finishedAt: startedAt.add({ seconds: 5 }),
    intervalMinutes: 1440,
    outcome: isOk ? 'ok' : 'failed',
    startedAt,
    summary,
  }
}

describe('the digest among the jobs (14d, 14i)', () => {
  let job = jobByKey(PROOFREADING_DIGEST_JOB)!

  it('runs every morning at seven', () => {
    assert.equal(scheduleText(1440, job.schedule), 'denně 7:00')
  })

  it('promises the next morning, and stops at noon after one without a run', () => {
    let latest = run(DIGEST, writeDigestRun({ kind: 'nothing' }), true)
    let tagAt = (moment: Temporal.Instant) =>
      jobTag(stateOfJob(job, latest, moment), moment, job, latest)
    assert.equal(
      tagAt(AFTER).detail?.replaceAll('\u00a0', ' '),
      'Poslední běh v 7:12 · další zítra v 7:00',
    )
    /* 12:05 the next day: the missed run was made up for until noon. */
    let noon = Temporal.Instant.from('2026-11-21T11:05:00Z')
    assert.equal(stateOfJob(job, latest, noon).kind, 'ok')
    let past = noon.add({ seconds: 1 })
    let state = stateOfJob(job, latest, past)
    assert.equal(state.kind, 'stopped')
    assert.equal(isJobInBanner(job, [latest], past), true)
    assert.equal(
      stoppedCalloutText(state, 1440, past, job)?.replaceAll('\u00a0', ' '),
      'Úloha má běžet každý den v 7:00. Z běhu podle plánu se naposledy ohlásila 20. 11. v 7:12. Příčinu aplikace nezná.',
    )
  })

  it('stands in the banner from the first unconfirmed digest, never for a missing address', () => {
    let unconfirmed = run(DIGEST, writeDigestRun({ kind: 'unconfirmed' }), false)
    let noAddress = run(DIGEST, writeDigestRun({ kind: 'no-address' }), false)
    assert.equal(isDigestAlarm(unconfirmed), true)
    assert.equal(isJobInBanner(job, [unconfirmed], AFTER), true)
    assert.equal(isJobInBanner(job, [noAddress, noAddress], AFTER), false)
    assert.equal(
      jobTag(stateOfJob(job, noAddress, AFTER), AFTER, job, noAddress).detail?.replaceAll(' ', ' '),
      'Poslední běh v 7:12 · chybí adresa korektorů',
    )
  })
})
