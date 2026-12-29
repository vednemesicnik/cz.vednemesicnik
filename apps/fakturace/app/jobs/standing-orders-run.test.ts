import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import {
  type StandingOrdersRun,
  standingOrdersCallout,
  standingOrdersEvent,
  standingOrdersNote,
  writeStandingOrdersRun,
} from './standing-orders-run.ts'

function record(summary: string | null): JobRunRecord {
  let startedAt = Temporal.Instant.from('2026-12-14T02:00:00Z')
  return {
    error: null,
    finishedAt: startedAt,
    intervalMinutes: 60,
    outcome: 'ok',
    startedAt,
    summary,
  }
}

/** The three texts of a run, with ordinary spaces. */
function wordsOf(run: Partial<StandingOrdersRun> | string | null) {
  let stored = record(typeof run === 'string' || run === null ? run : writeStandingOrdersRun(run))
  let plain = (text: string | null) => text?.replaceAll(NBSP, ' ') ?? null
  return {
    callout: plain(standingOrdersCallout(stored)),
    event: plain(standingOrdersEvent(stored)),
    note: plain(standingOrdersNote(stored)),
  }
}

describe('the words of a run of the standing orders', () => {
  it('say nothing of a run with nothing to say, or one that did not say', () => {
    for (let run of [{}, null]) {
      assert.deepEqual(wordsOf(run), { callout: null, event: null, note: null })
    }
  })

  it('read a run from before signers were checked', () => {
    let { callout, note } = wordsOf('{"unfiled":["20260014"]}')

    assert.equal(
      callout,
      'U faktury 20260014 se nepodařilo uložit PDF. Úloha to automaticky zkusí znovu.',
    )
    assert.equal(note, '1 faktura bez PDF')
  })

  it('name the signer whose check an invoice waits for, and how long', () => {
    let failed = 'Členství účtu Hana Vzorová, který za spolek podepisuje, se nepodařilo ověřit'

    assert.deepEqual(wordsOf({ waitsFor: 'Hana Vzorová' }), {
      callout: `${failed}. Úloha to automaticky zkusí znovu. Pokud se členství nepodaří ověřit do 24 hodin od prvního neúspěšného pokusu, faktury zůstanou jako koncepty.`,
      event: failed,
      note: 'neověřené členství podepisujícího',
    })
  })

  it('count the drafts left because of the signer, which is no failure', () => {
    let { callout, event, note } = wordsOf({ drafts: { outside: 1, unverified: 5 } })

    assert.equal(callout, null)
    assert.equal(note, null)
    assert.equal(
      event,
      '1 faktura zůstala jako koncept: podepisující není v žádné ze skupin s přístupem · 5 faktur zůstalo jako koncept: členství podepisujícího nešlo 24 hodin ověřit',
    )
  })
})
