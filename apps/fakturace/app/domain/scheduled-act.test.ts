import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import { type SignerStanding, scheduledAct } from './scheduled-act.ts'

const AT = Temporal.Instant.from('2026-08-01T04:00:00Z')
const NAME = 'Hana Vzorová'

const STATE = createSeedState()
const COMPLETE = { ...STATE.customers[0]!, city: 'Praha 4', street: 'Příkladná 12', zip: '000 06' }
const INCOMPLETE = { ...COMPLETE, city: '', street: '', zip: '' }
const PLAN = { ...STATE.recurrences[0]!, outcome: 'issued' as const }

function signedBy(standing: SignerStanding) {
  return { name: NAME, standing }
}

function waiting(hours: number) {
  return { ...PLAN, waitingSince: AT.subtract({ hours }) }
}

describe('what the scheduler does with a due rule', () => {
  it('issues under a member of an access group, and without a name while nobody is appointed', () => {
    let signers = [signedBy('member'), null]

    for (let signer of signers) {
      let act = scheduledAct({ at: AT, customer: COMPLETE, plan: PLAN, signer })
      assert.deepEqual(act, { kind: 'issue' })
    }
  })

  it('leaves a draft at once under somebody in no group', () => {
    let act = scheduledAct({
      at: AT,
      customer: COMPLETE,
      plan: PLAN,
      signer: signedBy('outside'),
    })

    assert.deepEqual(act, {
      detail: '',
      kind: 'draft',
      signer: { name: NAME, standing: 'outside' },
    })
  })

  it('waits for an unanswered check from the first one, and leaves a draft after 24 hours', () => {
    let signer = signedBy('unverified')
    let actOn = (plan: typeof PLAN) => scheduledAct({ at: AT, customer: COMPLETE, plan, signer })

    assert.deepEqual(actOn(PLAN), { kind: 'wait', since: AT })
    assert.deepEqual(actOn(waiting(23)), { kind: 'wait', since: AT.subtract({ hours: 23 }) })
    assert.deepEqual(actOn(waiting(24)), {
      detail: '',
      kind: 'draft',
      signer: { name: NAME, standing: 'unverified' },
    })
  })

  it('leaves a draft at once without an address, and names the signer who could not sign either', () => {
    let detail = 'chyběla adresa odběratele'
    let actFor = (standing: SignerStanding) =>
      scheduledAct({ at: AT, customer: INCOMPLETE, plan: PLAN, signer: signedBy(standing) })

    assert.deepEqual(actFor('member'), { detail, kind: 'draft', signer: null })
    assert.deepEqual(actFor('unverified'), {
      detail,
      kind: 'draft',
      signer: { name: NAME, standing: 'unverified' },
    })
  })

  it('asks nothing of the signer where the rule only leaves drafts', () => {
    let act = scheduledAct({
      at: AT,
      customer: INCOMPLETE,
      plan: { ...PLAN, outcome: 'draft' },
      signer: signedBy('outside'),
    })

    assert.deepEqual(act, {
      detail: 'pravidlo mělo vytvořit jen koncept',
      kind: 'draft',
      signer: null,
    })
  })
})
