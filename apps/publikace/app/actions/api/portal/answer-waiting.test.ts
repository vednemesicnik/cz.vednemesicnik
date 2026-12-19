import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { WAITING_BODY_LIMIT } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { appOrigin, type Environment } from '../../../auth/environment.server.ts'
import { createProofreadersStore } from '../../../data/proofreaders.server.ts'
import { now, stamp } from '../../../domain/time.ts'
import { createArticleStore } from '../../../data/articles.server.ts'
import { createArtworkStore } from '../../../data/artworks.server.ts'
import {
  createTestApp,
  seedAdmin,
  seedArticle,
  seedBatch,
  seedIssue,
  TEST_ENVIRONMENT,
  type TestApp,
} from '../../../test-app.server.ts'
import { seedApproval, seedClauseReply } from '../../../seed-approval.server.ts'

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

/** Asks as Portál does: `{ email }` signed with Portál's secret, now. */
function ask(app: TestApp, email: unknown): Promise<Response> {
  let envelope = signEnvelope(
    SECRET,
    JSON.stringify({ email }),
    Math.floor(now().epochMilliseconds / 1000),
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

const ORIGIN = appOrigin(ENVIRONMENT)
const REPLY = 'Souhlasím, jen opravte prosím jméno fotografa.'

/** Makes the proofreaders' address `PROOFREADERS`, with `members` its members. */
async function seedProofreaders(app: TestApp, members: (email: string) => MembershipAnswer) {
  await createProofreadersStore(app.database).save(PROOFREADERS, MARIE, now())
  app.setMembership(PROOFREADERS, members)
}

/** The batch's provider answered its request at `at` with something other than „Souhlasím“. */
async function seedBatchReply(
  app: TestApp,
  article: Awaited<ReturnType<typeof seedArticle>>,
  issueId: string,
  at: Temporal.Instant,
) {
  let batch = await seedBatch(app, article, issueId)
  await app.database.exec(
    sql`UPDATE artwork_batches SET reply_message_id = 'm-batch', reply_received_at = ${stamp(at)},
          reply_text = ${REPLY}, is_exact_consent = 0
        WHERE id = ${batch.id}`,
  )
}

/** Hands the article over to proofreading at `at`. */
async function handOver(app: TestApp, articleId: string, at: Temporal.Instant) {
  let result = await createArticleStore(app.database).handOver(
    articleId,
    { email: MARIE, name: 'Marie Horáková' },
    at,
  )
  assert.equal(result.kind, 'done')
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
        let response = await app.fetch(new Request(new URL(path, ORIGIN), init))
        assert.equal(response.status, 413, path)
      }
    } finally {
      await app.close()
    }
  })

  it('logs the caller and the outcome, never the address', async (t) => {
    let { app } = await setup((email) => (email === TOMAS ? MEMBER : NOT_MEMBER))
    try {
      await seedProofreaders(app, (email) => (email === JAKUB ? MEMBER : NOT_MEMBER))
      let lines: string[] = []
      t.mock.method(console, 'log', (line: unknown) => {
        lines.push(String(line))
      })
      await ask(app, MARIE)
      await ask(app, JAKUB)
      await ask(app, EVA)
      await ask(app, 'no address')
      let portal = lines.filter((line) => line.startsWith('[portal]'))
      assert.deepEqual(portal, [
        '[portal] portal: review; editor, not-proofreader',
        '[portal] portal: proofreading; not-editor, proofreader',
        '[portal] portal: nothing; not-editor, not-proofreader',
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

  it('tells a named editor-in-chief how the issue in progress stands and what waits in Ke kontrole', async () => {
    let { app } = await setup()
    try {
      let issueId = await seedIssue(app, 'VDM_2026_6')
      let approved = await seedArticle(app, issueId, 'Školní jídelna po roce')
      await seedArticle(app, issueId, 'Kavárna v knihovně: rok poté')
      await seedApproval(app, approved.articleId)

      assert.deepEqual(await cardsOf(await ask(app, 'Marie@VedneMesicnik.test')), [
        { count: 1, href: `${ORIGIN}/issues/VDM_2026_6`, kind: 'issue-progress', total: 2 },
        { count: 0, href: `${ORIGIN}/review`, kind: 'review' },
      ])
    } finally {
      await app.close()
    }
  })

  it('counts the articles’ and the artworks’ replies of Ke kontrole together, since the oldest', async () => {
    let { app } = await setup()
    try {
      let issueId = await seedIssue(app, 'VDM_2026_6')
      let first = await seedArticle(app, issueId, 'Školní jídelna po roce')
      let second = await seedArticle(app, issueId, 'Kavárna v knihovně: rok poté')
      let oldest = Temporal.Instant.from('2026-11-20T08:15:00Z')
      await seedClauseReply(app, first.articleId, oldest.add({ hours: 5 }), REPLY)
      await seedBatchReply(app, second, issueId, oldest)
      let panel =
        (await createArticleStore(app.database).reviewCount()) +
        (await createArtworkStore(app.database).reviewCount())

      let cards = await cardsOf(await ask(app, MARIE))
      assert.deepEqual(cards[1], {
        count: panel,
        href: `${ORIGIN}/review`,
        kind: 'review',
        oldestAt: oldest.toString(),
      })
      assert.equal(panel, 2)
      let answer = JSON.stringify(cards)
      for (let secret of [REPLY, 'Školní jídelna', 'Kavárna', 'Klára', 'klara']) {
        assert.equal(answer.includes(secret), false, secret)
      }
    } finally {
      await app.close()
    }
  })

  it('tells a member of a listed group, and asks the service once in ten minutes', async () => {
    let { app, asks } = await setup((email) => (email === TOMAS ? MEMBER : NOT_MEMBER))
    try {
      await seedIssue(app, 'VDM_2026_6')
      let expected = [
        { count: 0, href: `${ORIGIN}/issues/VDM_2026_6`, kind: 'issue-progress', total: 0 },
        { count: 0, href: `${ORIGIN}/review`, kind: 'review' },
      ]
      assert.deepEqual(await cardsOf(await ask(app, TOMAS)), expected)
      assert.deepEqual(await cardsOf(await ask(app, TOMAS)), expected)
      assert.equal(asks.count, 1)
    } finally {
      await app.close()
    }
  })

  it('tells a proofreader, by the address or as its member, what waits to be taken', async () => {
    let { app } = await setup()
    try {
      let issueId = await seedIssue(app, 'VDM_2026_6')
      await seedProofreaders(app, (email) => (email === JAKUB ? MEMBER : NOT_MEMBER))
      let empty = [{ count: 0, href: `${ORIGIN}/proofreading`, kind: 'proofreading' }]
      assert.deepEqual(await cardsOf(await ask(app, JAKUB)), empty)
      assert.deepEqual(await cardsOf(await ask(app, PROOFREADERS)), empty)

      let earliest = Temporal.Instant.from('2026-11-21T07:30:00Z')
      let first = await seedArticle(app, issueId, 'Školní jídelna po roce')
      let second = await seedArticle(app, issueId, 'Kavárna v knihovně: rok poté')
      await handOver(app, first.articleId, earliest.add({ hours: 26 }))
      await handOver(app, second.articleId, earliest)
      let panel = await createArticleStore(app.database).queueCount()
      assert.equal(panel, 2)
      assert.deepEqual(await cardsOf(await ask(app, JAKUB)), [
        {
          count: panel,
          href: `${ORIGIN}/proofreading`,
          kind: 'proofreading',
          oldestAt: earliest.toString(),
        },
      ])
    } finally {
      await app.close()
    }
  })

  it('tells somebody who is both all three, and nobody else anything', async () => {
    let { app } = await setup((email) => (email === TOMAS ? MEMBER : NOT_MEMBER))
    try {
      await seedIssue(app, 'VDM_2026_6')
      await seedProofreaders(app, (email) => (email === TOMAS ? MEMBER : NOT_MEMBER))
      let kinds = (await cardsOf(await ask(app, TOMAS))).map(
        (card) => (card as { kind: string }).kind,
      )
      assert.deepEqual(kinds, ['issue-progress', 'review', 'proofreading'])
      assert.deepEqual(await cardsOf(await ask(app, EVA)), [])
      assert.deepEqual(await cardsOf(await ask(app, 'tereza.vlkova@external.test')), [])
    } finally {
      await app.close()
    }
  })

  it('leaves out the cards of a role the membership service cannot vouch for', async () => {
    let { app } = await setup(() => ({ status: 'unavailable' }))
    try {
      await seedIssue(app, 'VDM_2026_6')
      await seedProofreaders(app, () => ({ status: 'unavailable' }))
      /* Tomáš is an editor-in-chief and a proofreader only through groups: nothing is sure. */
      assert.deepEqual(await cardsOf(await ask(app, TOMAS)), [])
      /* Marie is named in Přístup, so her editor's cards stand while her proofreading is unsure. */
      let marie = (await cardsOf(await ask(app, MARIE))) as { kind: string }[]
      assert.deepEqual(
        marie.map((card) => card.kind),
        ['issue-progress', 'review'],
      )
      /* The proofreaders' address itself is a proofreader without asking. */
      let address = (await cardsOf(await ask(app, PROOFREADERS))) as { kind: string }[]
      assert.deepEqual(
        address.map((card) => card.kind),
        ['proofreading'],
      )
    } finally {
      await app.close()
    }
  })

  it('takes the newest active issue, and leaves the progress card out when none is in progress', async () => {
    let { app } = await setup()
    try {
      let closed = await seedIssue(app, 'VDM_2026_5')
      await app.database.exec(
        sql`UPDATE issues SET closed_at = ${stamp(now())} WHERE id = ${closed}`,
      )
      await seedIssue(app, 'VDM_2026_8', { isComplete: false })
      assert.deepEqual(await cardsOf(await ask(app, MARIE)), [
        { count: 0, href: `${ORIGIN}/review`, kind: 'review' },
      ])

      await seedIssue(app, 'VDM_2026_6')
      let newer = await seedIssue(app, 'VDM_2026_7')
      await app.database.exec(
        sql`UPDATE issues SET started_at = ${stamp(now())} WHERE id = ${newer}`,
      )
      let [card] = (await cardsOf(await ask(app, MARIE))) as { href: string }[]
      assert.equal(card?.href, `${ORIGIN}/issues/VDM_2026_7`)
    } finally {
      await app.close()
    }
  })
})
