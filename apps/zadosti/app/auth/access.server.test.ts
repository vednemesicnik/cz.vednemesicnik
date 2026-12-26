import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import {
  createGroupAnswers,
  RECHECK_AHEAD,
  SETTLED_TTL,
} from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { describe, it } from 'remix/test'

import { ACCOUNT_KIND, type RequestKind } from '../domain/request-kinds.ts'
import { createAccess, decidedKinds, isUnsure, signInStanding } from './access.server.ts'

/* A second kind only the suite has, decided by its group alone. */
const TEST_KIND: RequestKind = {
  formPath: '/form/test',
  id: 'test',
  isDecidedByAdministrator: false,
  portalCard: null,
  queueLabel: 'Testovací žádosti',
  queueObject: 'test',
  shareSentence: 'O test požádáte tady:',
}
const KINDS = [ACCOUNT_KIND, TEST_KIND]

const ADMIN = 'marie.horakova@vednemesicnik.test'
const ACCOUNTS = 'ucty-spravci@vednemesicnik.test'
const TESTERS = 'testeri@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'
const PETR = 'petr.maly@vednemesicnik.test'
const EVA = 'eva.svobodova@vednemesicnik.test'

function rule(groups: Record<string, string>) {
  let membership = createFakeMembership({
    [ACCOUNTS]: { members: [JANA], name: 'Správci účtů' },
    [TESTERS]: { members: [PETR, ADMIN], name: 'Testeři' },
  })
  let at = Temporal.Instant.from('2026-12-21T10:00:00Z')
  let isStuck = false
  let answers = createGroupAnswers(
    (email, group) => (isStuck ? new Promise(() => {}) : membership.check(email, group)),
    () => at,
  )
  let access = createAccess({
    administratorEmail: ADMIN,
    answers,
    groups: async () => new Map(Object.entries(groups)),
    kinds: KINDS,
  })
  return {
    access,
    answers,
    later(duration: Temporal.Duration) {
      at = at.add(duration)
    },
    membership,
    /** From now on the script takes a question and never answers it. */
    stick() {
      isStuck = true
    },
  }
}

async function standings(groups: Record<string, string>, email: string) {
  let found = await rule(groups).access.accessOf(email)
  return { ...Object.fromEntries(found.kinds), isAdministrator: found.isAdministrator }
}

describe('who decides which kind', () => {
  it('gives the administrator the account requests with no group set, and nothing else', async () => {
    assert.deepEqual(await standings({}, ADMIN), {
      account: 'decides',
      isAdministrator: true,
      test: 'not',
    })
    assert.deepEqual(await standings({}, ` ${ADMIN.toUpperCase()} `), {
      account: 'decides',
      isAdministrator: true,
      test: 'not',
    })
  })

  it('gives each group its own kind, and the administrator another only by its group', async () => {
    let groups = { account: ACCOUNTS, test: TESTERS }
    assert.deepEqual(await standings(groups, JANA), {
      account: 'decides',
      isAdministrator: false,
      test: 'not',
    })
    assert.deepEqual(await standings(groups, PETR), {
      account: 'not',
      isAdministrator: false,
      test: 'decides',
    })
    assert.deepEqual(await standings(groups, ADMIN), {
      account: 'decides',
      isAdministrator: true,
      test: 'decides',
    })
    assert.deepEqual(await standings(groups, EVA), {
      account: 'not',
      isAdministrator: false,
      test: 'not',
    })
  })

  it('takes a group the script does not know for a no', async () => {
    let { access, membership } = rule({ account: ACCOUNTS, test: TESTERS })
    membership.setMode('unknown-group')

    let found = await access.accessOf(PETR)

    assert.deepEqual(Object.fromEntries(found.kinds), { account: 'not', test: 'not' })
    assert.equal(signInStanding(found), 'not-admin')
  })

  it('leaves a kind unknown while the script does not answer, but not the administrator’s', async () => {
    let { access, membership } = rule({ account: ACCOUNTS, test: TESTERS })
    membership.setMode('unavailable')

    let jana = await access.accessOf(JANA)
    let admin = await access.accessOf(ADMIN)

    assert.deepEqual(Object.fromEntries(jana.kinds), { account: 'unknown', test: 'unknown' })
    assert.equal(signInStanding(jana), 'unavailable')
    assert.ok(isUnsure(jana))
    assert.deepEqual(Object.fromEntries(admin.kinds), { account: 'decides', test: 'unknown' })
    assert.equal(signInStanding(admin), 'allowed')
    assert.deepEqual(
      decidedKinds(admin, KINDS).map((kind) => kind.id),
      ['account'],
    )
  })

  it('lets in whoever decides a kind and refuses whoever decides none', async () => {
    let groups = { account: ACCOUNTS, test: TESTERS }
    let { access } = rule(groups)
    assert.equal(signInStanding(await access.accessOf(JANA)), 'allowed')
    assert.equal(signInStanding(await access.accessOf(PETR)), 'allowed')
    assert.equal(signInStanding(await access.accessOf(EVA)), 'not-admin')
  })

  it('reads a kept answer without waiting while the script is asked again', async () => {
    let { access, later, stick } = rule({ account: ACCOUNTS, test: TESTERS })
    await access.accessOf(JANA)
    stick()
    later(RECHECK_AHEAD)
    assert.equal((await access.accessOf(JANA)).kinds.get('account'), 'decides')
  })

  it('closes the queue of a group somebody left, after 10 minutes at the latest', async () => {
    let asked = rule({ account: ACCOUNTS, test: TESTERS })
    await asked.access.accessOf(JANA)
    asked.membership.setMembers(ACCOUNTS, [])
    asked.later(RECHECK_AHEAD)
    await asked.access.accessOf(JANA)
    await asked.answers.idle()
    assert.equal(signInStanding(await asked.access.accessOf(JANA)), 'not-admin')

    let paused = rule({ account: ACCOUNTS, test: TESTERS })
    await paused.access.accessOf(JANA)
    paused.membership.setMembers(ACCOUNTS, [])
    paused.later(SETTLED_TTL)
    assert.equal(signInStanding(await paused.access.accessOf(JANA)), 'not-admin')
  })
})
