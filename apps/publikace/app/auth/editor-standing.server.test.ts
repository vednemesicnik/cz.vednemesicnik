import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { describe, it } from 'remix/test'

import { now } from '../domain/time.ts'
import { createTestApp, seedAdmin, TEST_DOMAIN, type TestApp } from '../test-app.server.ts'
import { createEditorStanding } from './editor-standing.server.ts'
import { AUTHORIZATION_TTL_MS, UNSETTLED_RETRY_MS } from './session.server.ts'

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
  let standing = createEditorStanding({
    async checkMembership(email, group) {
      asks.push(`${email} ${group}`)
      return answer(email)
    },
    directory: app.directory,
    domain: TEST_DOMAIN,
    now: () => clock.at,
  })
  return { asks, clock, standing }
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

  it('takes a member of a listed group and keeps the answer for ten minutes', async () => {
    let app = await createTestApp()
    try {
      let { asks, clock, standing } = await standingOf(app, (email) =>
        email === TOMAS ? MEMBER : NOT_MEMBER,
      )
      assert.equal(await standing(TOMAS), 'editor')
      assert.equal(await standing('eva.mala@vednemesicnik.test'), 'not-editor')
      clock.at += AUTHORIZATION_TTL_MS - 1
      assert.equal(await standing(TOMAS), 'editor')
      assert.equal(asks.length, 2)
      clock.at += 1
      assert.equal(await standing(TOMAS), 'editor')
      assert.equal(asks.length, 3)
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

  it('keeps at most a thousand addresses, forgetting the oldest first', async () => {
    let app = await createTestApp()
    try {
      let { asks, standing } = await standingOf(app, () => NOT_MEMBER)
      for (let index = 0; index <= 1000; index += 1) {
        await standing(`redaktor${index}@vednemesicnik.test`)
      }
      assert.equal(asks.length, 1001)
      await standing('redaktor1000@vednemesicnik.test')
      assert.equal(asks.length, 1001, 'the newest is still kept')
      await standing('redaktor0@vednemesicnik.test')
      assert.equal(asks.length, 1002, 'the oldest was forgotten')
    } finally {
      await app.close()
    }
  })
})
