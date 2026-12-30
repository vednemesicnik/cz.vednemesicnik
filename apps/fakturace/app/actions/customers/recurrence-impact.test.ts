import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../../data/fixtures.server.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { authorOf } from '../../domain/person.ts'
import { recurrenceImpact } from './recurrence-impact.ts'

const TODAY = Temporal.PlainDate.from('2026-07-28')
const CUSTOMER = createSeedState().customers[0]!
const RUNNING: RecurrencePlan = {
  ...createSeedState().recurrences[0]!,
  end: { kind: 'when-switched-off' },
  ended: null,
  issued: 0,
  lastIssuedOn: null,
  paused: null,
  period: 'monthly',
  startsOn: Temporal.PlainDate.from('2026-08-01'),
}
const STAMP = { at: Temporal.Instant.from('2026-07-20T10:00Z'), by: authorOf({ id: 'a1' }) }

describe('what a change of a customer does to their standing orders', () => {
  it('names the day the first of them reads it', () => {
    let impact = recurrenceImpact(CUSTOMER, [RUNNING], TODAY)
    assert.match(impact?.text ?? '', /1\.\s8\.\s2026/)
    assert.match(impact?.title ?? '', /použije\spravidlo\sopakování/)
    assert.match(
      recurrenceImpact(CUSTOMER, [RUNNING, RUNNING], TODAY)?.title ?? '',
      /použijí\spravidla\sopakování/,
    )
  })

  it('calls the invoice the next one once any of them has issued', () => {
    let over = { ...RUNNING, ended: STAMP, issued: 5 }

    assert.match(recurrenceImpact(CUSTOMER, [RUNNING], TODAY)?.text ?? '', /^První\sfaktura/)
    assert.match(recurrenceImpact(CUSTOMER, [over, RUNNING], TODAY)?.text ?? '', /^Další\sfaktura/)
  })

  it('claims that drafts stay only where the address is whole, since they wait for the rest', () => {
    let textFor = (customer: typeof CUSTOMER) =>
      recurrenceImpact(customer, [RUNNING], TODAY)?.text ?? ''

    assert.match(textFor(CUSTOMER), /koncepty.*nezmění\.$/)
    assert.match(textFor({ ...CUSTOMER, city: '', zip: '' }), /číslo\sobjednávky\.$/)
  })

  it('is nothing when none of them runs', () => {
    assert.equal(recurrenceImpact(CUSTOMER, [], TODAY), null)
    assert.equal(recurrenceImpact(CUSTOMER, [{ ...RUNNING, paused: STAMP }], TODAY), null)
    assert.equal(recurrenceImpact(CUSTOMER, [{ ...RUNNING, ended: STAMP }], TODAY), null)
  })

  it('waits for the archive to be left', () => {
    let archived = { ...CUSTOMER, archived: true }
    let impact = recurrenceImpact(archived, [{ ...RUNNING, paused: STAMP }], TODAY)

    assert.match(impact?.title ?? '', /^Pravidlo\sopakování\sje\spozastavené/)
    assert.equal(recurrenceImpact(archived, [{ ...RUNNING, ended: STAMP }], TODAY), null)
  })
})
