import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { neverAnswer } from '@vednemesicnik/server-kit/never-answer.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { verifyEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { describe, it, type TestContext } from 'remix/test'

import { type AcceptOutcome, createRoster } from './roster.server.ts'

const AT = Temporal.Instant.from('2026-12-22T13:05:00Z')
const SECRET = 'fictional-secret-of-the-roster-suite'
const ORIGIN = 'https://publikace.vednemesicnik.test'
const JAN = { email: 'jan.kovar@external.test', name: 'Jan Kovář', requestId: newRowId() }
const ACCEPTANCE = { name: 'Jan Kovář', outcome: 'new', roles: ['Redaktorka/redaktor'] }
const DECISION = {
  ...JAN,
  acceptedBy: { email: 'hana.simkova@vednemesicnik.test', name: 'Hana Šimková' },
  personId: null,
  roleIds: [newRowId()],
  seenPersonIds: [],
}

type Answer = (init: RequestInit) => Promise<Response> | Response

/** The client over `answer`, with all it sent, logged and reported. */
function rosterOf(testContext: TestContext, answer: Answer) {
  let sent: { body: unknown; url: string }[] = []
  let logged: string[] = []
  let reported: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => {
    logged.push(String(line))
  })
  let roster = createRoster({
    fetch: async (input, init = {}) => {
      let envelope = verifyEnvelope(String(init.body), [{ name: 'zadosti', secret: SECRET }], AT)
      sent.push({ body: envelope.ok ? JSON.parse(envelope.payload) : null, url: String(input) })
      return answer(init)
    },
    now: () => AT,
    reportError: (error, area) => {
      reported.push(`${area}: ${String(error)}`)
    },
    source: { origin: ORIGIN, secret: SECRET, url: ORIGIN },
    timeoutMs: 20,
  })
  return { logged, reported, roster, sent }
}

describe('the roster in Publikace', () => {
  it('is asked who matches, by a signed call', async (testContext) => {
    let person = {
      emails: [JAN.email],
      id: newRowId(),
      isInNewsroom: false,
      joinedOn: null,
      leftOn: '2026-06-30',
      match: 'both',
      name: JAN.name,
      roles: [],
    }
    let role = { id: newRowId(), name: 'Redaktorka/redaktor' }
    let { roster, sent } = rosterOf(testContext, () =>
      Response.json({ earlier: null, people: [person], roles: [role] }),
    )
    let outcome = await roster.lookUp(JAN)
    assert.deepEqual(sent, [{ body: JAN, url: `${ORIGIN}/api/v1/zadosti/enrolment/lookup` }])
    assert.equal(outcome.kind, 'answered')
    if (outcome.kind !== 'answered') return
    assert.equal(outcome.lookup.people[0]?.leftOn?.toString(), '2026-06-30')
    assert.deepEqual(outcome.lookup.roles, [role])
  })

  it('tells what an acceptance wrote before', async (testContext) => {
    for (let earlier of [{ acceptance: ACCEPTANCE, kind: 'accepted' }, { kind: 'erased' }]) {
      let { roster } = rosterOf(testContext, () =>
        Response.json({ earlier, people: [], roles: [] }),
      )
      let outcome = await roster.lookUp(JAN)
      assert.deepEqual(outcome.kind === 'answered' && outcome.lookup.earlier, earlier)
    }
  })

  it('says what an acceptance ended in', async (testContext) => {
    let answers: unknown[] = [
      { acceptance: ACCEPTANCE, isRepeated: false, kind: 'accepted' },
      { kind: 'changed' },
      { kind: 'erased' },
    ]
    for (let answer of answers) {
      let { roster, sent } = rosterOf(testContext, () => Response.json(answer))
      assert.deepEqual(await roster.accept(DECISION), answer as AcceptOutcome)
      assert.deepEqual(sent, [{ body: DECISION, url: `${ORIGIN}/api/v1/zadosti/enrolment/accept` }])
    }
  })

  /* Whether the app reports it, and whether the acceptance is known not to have been written. */
  let failures: [string, Answer, { isRefused: boolean; isReported: boolean }][] = [
    ['silence', ({ signal }) => neverAnswer(signal), { isRefused: false, isReported: false }],
    [
      'a server error',
      () => new Response(null, { status: 503 }),
      { isRefused: false, isReported: false },
    ],
    [
      'a redirect',
      () => new Response(null, { status: 302 }),
      { isRefused: false, isReported: true },
    ],
    ['a refusal', () => new Response(null, { status: 401 }), { isRefused: true, isReported: true }],
    ['no JSON', () => new Response('<p>'), { isRefused: false, isReported: true }],
    [
      'an unknown outcome',
      () =>
        Response.json({
          acceptance: { ...ACCEPTANCE, outcome: 'moved' },
          isRepeated: false,
          kind: 'accepted',
        }),
      { isRefused: false, isReported: true },
    ],
  ]
  for (let [name, answer, { isRefused, isReported }] of failures) {
    it(`takes ${name} for ${isRefused ? 'nothing written' : 'nobody knows'}, naming nobody`, async (testContext) => {
      let { logged, reported, roster } = rosterOf(testContext, answer)
      assert.deepEqual(await roster.lookUp(JAN), { kind: 'unanswered' })
      assert.deepEqual(await roster.accept(DECISION), {
        kind: isRefused ? 'refused' : 'unanswered',
      })
      assert.equal(logged.filter((line) => line.startsWith('[roster]')).length, 2)
      assert.equal(reported.length, isReported ? 2 : 0)
      assert.doesNotMatch([...logged, ...reported].join('\n'), /Kovář|jan\.kovar|Šimková/)
    })
  }
})
