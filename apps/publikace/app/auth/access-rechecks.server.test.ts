import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import type { AccessDecision } from './access.server.ts'
import { createAccessRechecks } from './access-rechecks.server.ts'
import { AUTHORIZATION_TTL_MS } from './session.server.ts'

const JAN = 'jan@vednemesicnik.test'

function allowed(isSettled = true): AccessDecision {
  return {
    allowed: true,
    displayName: 'Jan Novák',
    email: JAN,
    isSettled,
    roles: { isEditor: true, isProofreader: false },
  }
}

/** An answer the test hands over when it chooses, counting how often it was asked for. */
function held() {
  let resolve: (decision: AccessDecision) => void = () => {}
  let fake = {
    answer: (decision: AccessDecision) => resolve(decision),
    ask: () => {
      fake.asked += 1
      return new Promise<AccessDecision>((settle) => {
        resolve = settle
      })
    },
    asked: 0,
  }
  return fake
}

describe('the re-checks of access in the background', () => {
  it('asks once per address while a re-check is under way', async () => {
    let rechecks = createAccessRechecks({ reportError: () => {} })
    let service = held()

    rechecks.start(JAN, service.ask)
    rechecks.start(JAN, service.ask)
    assert.equal(service.asked, 1)
    assert.equal(rechecks.newer(JAN, 0), null)

    service.answer(allowed())
    await rechecks.idle()
    rechecks.start(JAN, service.ask)
    assert.equal(service.asked, 2)
  })

  it('keeps a settled yes and a no, newer than the session asking', async () => {
    let rechecks = createAccessRechecks({ reportError: () => {} })
    let before = Date.now() - 1

    rechecks.start(JAN, async () => allowed())
    await rechecks.idle()
    let yes = rechecks.newer(JAN, before)
    assert.equal(yes?.allowed, true)
    assert.equal(yes?.allowed === true ? yes.stored.isEditor : null, true)
    assert.equal(rechecks.newer(JAN, yes?.decidedAt ?? 0), null, 'not newer than itself')

    rechecks.start(JAN, async () => ({ allowed: false, email: JAN, reason: 'notlisted' }))
    await rechecks.idle()
    assert.deepEqual(
      { ...rechecks.newer(JAN, before), decidedAt: 0 },
      { allowed: false, decidedAt: 0, email: JAN, reason: 'notlisted' },
    )
  })

  it('keeps neither a "don’t know" nor a yes a service did not fully answer', async () => {
    let rechecks = createAccessRechecks({ reportError: () => {} })

    rechecks.start(JAN, async () => ({ allowed: false, email: JAN, reason: 'unavailable' }))
    await rechecks.idle()
    rechecks.start(JAN, async () => allowed(false))
    await rechecks.idle()

    assert.equal(rechecks.newer(JAN, 0), null)
  })

  it('forgets an answer once every session older than it has expired', async () => {
    let offset = 0
    let rechecks = createAccessRechecks({ now: () => Date.now() + offset, reportError: () => {} })

    rechecks.start(JAN, async () => ({ allowed: false, email: JAN, reason: 'notlisted' }))
    await rechecks.idle()
    offset = AUTHORIZATION_TTL_MS - 1000
    assert.notEqual(rechecks.newer(JAN, 0), null)

    offset = AUTHORIZATION_TTL_MS + 1000
    assert.equal(rechecks.newer(JAN, 0), null)
  })

  it('reports a re-check that throws and lets the next one start', async (t) => {
    t.mock.method(console, 'error', () => {})
    let reported: string[] = []
    let rechecks = createAccessRechecks({ reportError: (_error, area) => reported.push(area) })

    rechecks.start(JAN, async () => {
      throw new Error('the database is closed')
    })
    await rechecks.idle()

    assert.deepEqual(reported, ['auth'])
    assert.equal(rechecks.newer(JAN, 0), null)
    rechecks.start(JAN, async () => allowed())
    await rechecks.idle()
    assert.notEqual(rechecks.newer(JAN, 0), null)
  })
})
