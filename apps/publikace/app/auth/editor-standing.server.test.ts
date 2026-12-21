import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { describe, it } from 'remix/test'

import { now } from '../domain/time.ts'
import { createTestApp, seedAdmin, TEST_DOMAIN, type TestApp } from '../test-app.server.ts'
import { createEditorStanding } from './editor-standing.server.ts'
import { AUTHORIZATION_TTL_MS, RECHECK_AHEAD_MS, UNSETTLED_RETRY_MS } from './session.server.ts'

const GROUP = 'sefredaktorstvo@vednemesicnik.test'
const MARIE = 'marie@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'

/**
 * A standing over the app's directory, with Marie its administrator and `GROUP` listed, a membership service that answers
 * `answer` and counts its asks, and a clock the test moves.
 */
async function standingOf(app: TestApp, answer: (email: string) => MembershipAnswer) {
  await seedAdmin(app, MARIE)
  let added = await app.directory.addGroup(MARIE, GROUP, 'Šéfredaktorstvo', now())
  assert.equal(added.ok, true)
  let clock = { at: 1_000_000 }
  let asks: string[] = []
  let answers = createGroupAnswers(
    async (email, group) => {
      asks.push(`${email} ${group}`)
      return answer(email)
    },
    () => Temporal.Instant.fromEpochMilliseconds(clock.at),
  )
  let standing = createEditorStanding({ answers, directory: app.directory, domain: TEST_DOMAIN })
  return { answers, asks, clock, standing }
}

const MEMBER: MembershipAnswer = { displayName: null, groupName: null, status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: null, status: 'not-member' }

describe('the editor standing', () => {
  it('takes a named account without asking, and refuses an address off the domain', async () => {
    let app = await createTestApp()
    try {
      let { asks, standing } = await standingOf(app, () => MEMBER)
      assert.equal(await standing('Marie@VedneMesicnik.test'), 'editor')
      assert.equal(await standing('tereza.vlkova@external.test'), 'not-editor')
      assert.deepEqual(asks, [])
    } finally {
      await app.close()
    }
  })

  it('takes a member of a listed group, asks ahead from five minutes on and waits after ten', async () => {
    let app = await createTestApp()
    try {
      let groupAnswer: MembershipAnswer = MEMBER
      let { answers, asks, clock, standing } = await standingOf(app, (email) =>
        email === TOMAS ? groupAnswer : NOT_MEMBER,
      )
      assert.equal(await standing(TOMAS), 'editor')
      assert.equal(await standing('eva.mala@vednemesicnik.test'), 'not-editor')
      clock.at += RECHECK_AHEAD_MS - 1
      assert.equal(await standing(TOMAS), 'editor')
      assert.equal(asks.length, 2)

      groupAnswer = NOT_MEMBER
      clock.at += 1
      assert.equal(await standing(TOMAS), 'editor', 'answered from the kept one')
      assert.equal(asks.length, 3)
      await answers.idle()
      assert.equal(await standing(TOMAS), 'not-editor')

      groupAnswer = MEMBER
      clock.at += AUTHORIZATION_TTL_MS
      assert.equal(await standing(TOMAS), 'editor', 'waited for the service')
    } finally {
      await app.close()
    }
  })

  it('takes a group the service does not know as a no', async () => {
    let app = await createTestApp()
    try {
      let { standing } = await standingOf(app, () => ({ status: 'unknown-group' }))
      assert.equal(await standing(TOMAS), 'not-editor')
    } finally {
      await app.close()
    }
  })

  it('says it does not know when the service does not answer, and asks again a minute later', async () => {
    let app = await createTestApp()
    try {
      let answer: MembershipAnswer = { status: 'unavailable' }
      let { asks, clock, standing } = await standingOf(app, () => answer)
      assert.equal(await standing(TOMAS), 'unknown')
      answer = MEMBER
      assert.equal(await standing(TOMAS), 'unknown')
      assert.equal(asks.length, 1)
      clock.at += UNSETTLED_RETRY_MS
      assert.equal(await standing(TOMAS), 'editor')
      assert.equal(asks.length, 2)
    } finally {
      await app.close()
    }
  })

  it('asks once for questions about one address at the same time', async () => {
    let app = await createTestApp()
    try {
      let { asks, standing } = await standingOf(app, () => MEMBER)
      let answers = await Promise.all([standing(TOMAS), standing(TOMAS), standing(TOMAS)])
      assert.deepEqual(answers, ['editor', 'editor', 'editor'])
      assert.equal(asks.length, 1)
    } finally {
      await app.close()
    }
  })
})
