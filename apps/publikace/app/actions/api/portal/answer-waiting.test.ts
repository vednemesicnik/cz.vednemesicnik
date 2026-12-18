import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { appOrigin, type Environment } from '../../../auth/environment.server.ts'
import { createProofreadersStore } from '../../../data/proofreaders.server.ts'
import { now, stamp } from '../../../domain/time.ts'
import {
  createTestApp,
  seedAdmin,
  seedArticle,
  seedIssue,
  TEST_ENVIRONMENT,
  type TestApp,
} from '../../../test-app.server.ts'
import { WAITING_BODY_LIMIT } from './answer-waiting.ts'
import { seedApproval } from '../../../seed-approval.server.ts'

const WAITING = '/api/v1/portal/waiting'
const SECRET = 'portal-secret-of-at-least-thirty-two-characters'
const ENVIRONMENT: Environment = { ...TEST_ENVIRONMENT, SOURCE_SECRET_PORTAL: SECRET }

const MARIE = 'marie@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'
const EVA = 'eva.mala@vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'
const GROUP = 'sefredaktorstvo@vednemesicnik.test'
const PROOFREADERS = 'korektori@vednemesicnik.test'

const MEMBER: MembershipAnswer = { displayName: null, groupName: null, status: 'member' }
const NOT_MEMBER: MembershipAnswer = { groupName: null, status: 'not-member' }

function post(app: TestApp, body: string): Promise<Response> {
  return app.fetch(
    new Request(new URL(WAITING, appOrigin(ENVIRONMENT)), {
      body,
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    }),
  )
}

/** Asks as Portál does: `{ email }` signed with `secret`, at `at`. */
function ask(
  app: TestApp,
  email: unknown,
  options: { at?: Temporal.Instant; secret?: string } = {},
): Promise<Response> {
  let at = options.at ?? now()
  let envelope = signEnvelope(
    options.secret ?? SECRET,
    JSON.stringify({ email }),
    Math.floor(at.epochMilliseconds / 1000),
  )
  return post(app, JSON.stringify(envelope))
}

async function cardsOf(response: Response): Promise<unknown[]> {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.getSetCookie().length, 0)
  return ((await response.json()) as { cards: unknown[] }).cards
}

/**
 * The app with Portál's secret, Marie named in Přístup and `GROUP` listed, whose members the
 * membership service names through `members` and counts the asks of.
 */
async function setup(members: (email: string) => MembershipAnswer = () => NOT_MEMBER) {
  let app = await createTestApp({ environment: ENVIRONMENT })
  await seedAdmin(app, MARIE)
  let added = await app.directory.addGroup(MARIE, GROUP, 'Šéfredaktorstvo', now())
  assert.equal(added.ok, true)
  let asks = { count: 0 }
  app.setMembership(GROUP, (email) => {
    asks.count += 1
    return members(email)
  })
  return { app, asks }
}

describe('the answer to Portál (POST /api/v1/portal/waiting)', () => {
  it('does not exist without the secret', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, MARIE)
      let response = await app.fetch(
        new Request(new URL(WAITING, appOrigin(TEST_ENVIRONMENT)), {
          body: JSON.stringify(signEnvelope(SECRET, JSON.stringify({ email: MARIE }), 0)),
          method: 'POST',
        }),
      )
      assert.equal(response.status, 404)
    } finally {
      await app.close()
    }
  })

  it('refuses a wrong secret, an old signature and a body that is no envelope', async () => {
    let { app } = await setup()
    try {
      let wrong = await ask(app, MARIE, { secret: 'another-secret-of-at-least-thirty-two-chars' })
      assert.equal(wrong.status, 401)
      let old = await ask(app, MARIE, { at: now().subtract({ minutes: 6 }) })
      assert.equal(old.status, 401)
      assert.equal((await post(app, 'not json')).status, 401)
      assert.equal((await post(app, '{}')).status, 401)
      assert.deepEqual(await wrong.json(), { error: 'invalid_signature' })
    } finally {
      await app.close()
    }
  })

  it('refuses a body over the limit and a payload without an address', async () => {
    let { app } = await setup()
    try {
      assert.equal((await post(app, 'x'.repeat(WAITING_BODY_LIMIT + 1))).status, 413)
      assert.equal((await ask(app, 42)).status, 400)
      assert.equal((await ask(app, 'no address')).status, 400)
    } finally {
      await app.close()
    }
  })

  it('reads a form body itself, under its own limit, on the path as written or percent-encoded', async () => {
    let { app } = await setup()
    try {
      for (let path of [WAITING, WAITING.replace('/api/', '/%61pi/')]) {
        /* Node sends a streamed body only half-duplex, an option the DOM's `RequestInit` lacks. */
        let init: RequestInit & { duplex: 'half' } = {
          body: new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(`a=${'x'.repeat(WAITING_BODY_LIMIT)}`))
              controller.close()
            },
          }),
          duplex: 'half',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          method: 'POST',
        }
        let response = await app.fetch(new Request(new URL(path, appOrigin(ENVIRONMENT)), init))
        assert.equal(response.status, 413, path)
      }
    } finally {
      await app.close()
    }
  })

  it('logs the caller and the outcome, never the address', async (t) => {
    let { app } = await setup((email) => (email === TOMAS ? MEMBER : NOT_MEMBER))
    try {
      let lines: string[] = []
      t.mock.method(console, 'log', (line: unknown) => {
        lines.push(String(line))
      })
      await ask(app, MARIE)
      await ask(app, TOMAS)
      await ask(app, EVA)
      await ask(app, 'no address')
      let portal = lines.filter((line) => line.startsWith('[portal]'))
      assert.deepEqual(portal, [
        '[portal] portal: nothing, no issue in progress',
        '[portal] portal: nothing, no issue in progress',
        '[portal] portal: nothing, not-editor',
        '[portal] portal: refused, invalid_payload',
      ])
      assert.equal(
        lines.some((line) => line.includes('vednemesicnik.test')),
        false,
      )
    } finally {
      await app.close()
    }
  })

  it('tells a named editor-in-chief how the issue in progress stands, in counts and a link', async () => {
    let { app } = await setup()
    try {
      let issueId = await seedIssue(app, 'VDM_2026_6')
      let approved = await seedArticle(app, issueId, 'Školní jídelna po roce')
      await seedArticle(app, issueId, 'Kavárna v knihovně: rok poté')
      await seedApproval(app, approved.articleId)

      assert.deepEqual(await cardsOf(await ask(app, 'Marie@VedneMesicnik.test')), [
        {
          count: 1,
          href: `${appOrigin(ENVIRONMENT)}/issues/VDM_2026_6`,
          kind: 'issue-progress',
          total: 2,
        },
      ])
    } finally {
      await app.close()
    }
  })

  it('tells a member of a listed group, and asks the service once in ten minutes', async () => {
    let { app, asks } = await setup((email) => (email === TOMAS ? MEMBER : NOT_MEMBER))
    try {
      await seedIssue(app, 'VDM_2026_6')
      let expected = [
        {
          count: 0,
          href: `${appOrigin(ENVIRONMENT)}/issues/VDM_2026_6`,
          kind: 'issue-progress',
          total: 0,
        },
      ]
      assert.deepEqual(await cardsOf(await ask(app, TOMAS)), expected)
      assert.deepEqual(await cardsOf(await ask(app, TOMAS)), expected)
      assert.equal(asks.count, 1)
    } finally {
      await app.close()
    }
  })

  it('tells nobody else anything: a proofreader, an address off the list or off the domain', async () => {
    let { app } = await setup()
    try {
      await seedIssue(app, 'VDM_2026_6')
      await createProofreadersStore(app.database).save(PROOFREADERS, MARIE, now())
      app.setMembership(PROOFREADERS, (email) => (email === JAKUB ? MEMBER : NOT_MEMBER))
      assert.deepEqual(await cardsOf(await ask(app, JAKUB)), [])
      assert.deepEqual(await cardsOf(await ask(app, EVA)), [])
      assert.deepEqual(await cardsOf(await ask(app, 'tereza.vlkova@external.test')), [])
    } finally {
      await app.close()
    }
  })

  it('tells nothing while the membership service does not answer', async () => {
    let { app } = await setup(() => ({ status: 'unavailable' }))
    try {
      await seedIssue(app, 'VDM_2026_6')
      assert.deepEqual(await cardsOf(await ask(app, TOMAS)), [])
    } finally {
      await app.close()
    }
  })

  it('takes the newest active issue, and tells nothing when none is in progress', async () => {
    let { app } = await setup()
    try {
      let closed = await seedIssue(app, 'VDM_2026_5')
      await app.database.exec(
        sql`UPDATE issues SET closed_at = ${stamp(now())} WHERE id = ${closed}`,
      )
      await seedIssue(app, 'VDM_2026_8', { isComplete: false })
      assert.deepEqual(await cardsOf(await ask(app, MARIE)), [])

      await seedIssue(app, 'VDM_2026_6')
      let newer = await seedIssue(app, 'VDM_2026_7')
      await app.database.exec(
        sql`UPDATE issues SET started_at = ${stamp(now())} WHERE id = ${newer}`,
      )
      let [card] = (await cardsOf(await ask(app, MARIE))) as { href: string }[]
      assert.equal(card?.href, `${appOrigin(ENVIRONMENT)}/issues/VDM_2026_7`)
    } finally {
      await app.close()
    }
  })
})
