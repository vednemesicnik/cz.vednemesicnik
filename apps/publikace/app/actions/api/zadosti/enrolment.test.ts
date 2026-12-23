import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { describe, it } from 'remix/test'

import { appOrigin, type Environment } from '../../../auth/environment.server.ts'
import { createRosterStore } from '../../../data/roster.server.ts'
import { now } from '../../../domain/time.ts'
import { seedRoster } from '../../../seed-roster.server.ts'
import { createTestApp, TEST_ENVIRONMENT, type TestApp } from '../../../test-app.server.ts'
import type { AcceptAnswer } from './accept-enrolment.ts'
import { ENROLMENT_ANSWERS_PER_HOUR } from './controller.ts'
import type { LookupAnswer } from './look-up-enrolment.ts'
import { ENROLMENT_BODY_LIMIT } from './signed-question.ts'

const SECRET = 'zadosti-secret-of-at-least-thirty-two-characters'
const WEB_SECRET = 'web-secret-of-at-least-thirty-two-characters'
const ENVIRONMENT: Environment = {
  ...TEST_ENVIRONMENT,
  SOURCE_SECRET_WEB: WEB_SECRET,
  SOURCE_SECRET_ZADOSTI: SECRET,
}
const JAN = { email: 'jan.kovar@external.test', name: 'Jan Kovář' }
const HANA = { email: 'hana.simkova@vednemesicnik.test', name: 'Hana Šimková' }

type Call = 'accept' | 'lookup'

function post(app: TestApp, call: Call, body: string): Promise<Response> {
  let url = new URL(`/api/v1/zadosti/enrolment/${call}`, appOrigin(ENVIRONMENT))
  return app.fetch(new Request(url, { body, method: 'POST' }))
}

function ask(app: TestApp, call: Call, question: unknown, secret = SECRET): Promise<Response> {
  let timestamp = Math.floor(now().epochMilliseconds / 1000)
  return post(app, call, JSON.stringify(signEnvelope(secret, JSON.stringify(question), timestamp)))
}

async function withRoster(run: (app: TestApp) => Promise<void>): Promise<void> {
  let app = await createTestApp({ environment: ENVIRONMENT })
  try {
    await seedRoster(app)
    await run(app)
  } finally {
    await app.close()
  }
}

async function lookUp(
  app: TestApp,
  applicant = JAN,
  requestId = newRowId(),
): Promise<LookupAnswer> {
  let response = await ask(app, 'lookup', { ...applicant, requestId })
  assert.equal(response.status, 200)
  return (await response.json()) as LookupAnswer
}

describe('the enrolments of Žádosti (POST /api/v1/zadosti/enrolment/…)', () => {
  it('do not exist without the secret', async () => {
    let app = await createTestApp()
    try {
      let question = { ...JAN, requestId: newRowId() }
      assert.equal((await ask(app, 'lookup', question)).status, 404)
      assert.equal((await ask(app, 'accept', question)).status, 404)
    } finally {
      await app.close()
    }
  })

  it('refuse another app’s secret and a body too large', () =>
    withRoster(async (app) => {
      let question = { ...JAN, requestId: newRowId() }
      for (let call of ['lookup', 'accept'] as const) {
        assert.equal((await ask(app, call, question, WEB_SECRET)).status, 401)
        assert.equal((await post(app, call, 'x'.repeat(ENROLMENT_BODY_LIMIT + 1))).status, 413)
      }
    }))

  it('refuse a question with any field out of shape, and write nothing', () =>
    withRoster(async (app) => {
      let { roles } = await lookUp(app)
      let roster = createRosterStore(app.database)
      let people = await roster.listPeople()
      let enrolment = { ...JAN, requestId: newRowId() }
      let acceptance = {
        ...enrolment,
        acceptedBy: HANA,
        personId: null,
        roleIds: [roles[1]!.id],
        seenPersonIds: [],
      }
      let wrongApplicants = [
        { requestId: '12' },
        { email: 'jan' },
        { name: ' ' },
        { name: 'a'.repeat(101) },
      ]
      let wrongDecisions = [
        { acceptedBy: undefined },
        { acceptedBy: { email: 'hana', name: null } },
        { acceptedBy: { email: HANA.email } },
        { personId: undefined },
        { personId: '12' },
        { roleIds: 'all' },
        { roleIds: ['12'] },
        { seenPersonIds: [12] },
      ]
      for (let wrong of wrongApplicants) {
        assert.equal((await ask(app, 'lookup', { ...enrolment, ...wrong })).status, 400)
      }
      for (let wrong of [...wrongApplicants, ...wrongDecisions]) {
        assert.equal((await ask(app, 'accept', { ...acceptance, ...wrong })).status, 400)
      }
      assert.equal((await ask(app, 'accept', [])).status, 400)
      assert.deepEqual(await roster.listPeople(), people)
      assert.equal((await ask(app, 'accept', acceptance)).status, 200)
    }))

  it('log what came of a call, never whom it was about', (testContext) =>
    withRoster(async (app) => {
      let lines: string[] = []
      testContext.mock.method(console, 'log', (line: unknown) => {
        lines.push(String(line))
      })
      let requestId = newRowId()
      let { roles } = await lookUp(app, JAN, requestId)
      let decision = { personId: null, roleIds: [roles[1]!.id], seenPersonIds: [] }
      await ask(app, 'accept', { ...JAN, ...decision, acceptedBy: HANA, requestId })
      await ask(app, 'accept', { ...JAN, acceptedBy: HANA, requestId })
      let own = lines.filter((line) => line.startsWith('[zadosti]'))
      assert.deepEqual(own, [
        '[zadosti] lookup: 0 match, not written',
        '[zadosti] accept: new',
        '[zadosti] refused: invalid_request',
      ])
      for (let part of ['Kovář', 'jan.kovar', 'Šimková', 'hana.simkova', requestId]) {
        assert.equal(lines.join('\n').includes(part), false)
      }
    }))

  it('tell the roles and only those who have the name or the address', () =>
    withRoster(async (app) => {
      let answer = await lookUp(app, { email: 'Alzbeta.Cerna@external.test', name: 'Jakub Novák' })
      assert.equal(answer.earlier, null)
      assert.deepEqual(answer.roles[0]?.name, 'Šéfredaktorka/šéfredaktor')
      let [alzbeta, jakub, ...others] = answer.people
      assert.deepEqual(others, [])
      assert.deepEqual(alzbeta, {
        emails: ['alzbeta.cerna@external.test'],
        id: alzbeta?.id,
        isInNewsroom: false,
        joinedOn: '2022-09-01',
        leftOn: '2026-06-30',
        match: 'email',
        name: 'Alžběta Černá',
        roles: ['Redaktorka/redaktor'],
      })
      assert.equal(jakub?.match, 'name')
    }))

  it('write an accepted enrolment once and tell what it wrote', () =>
    withRoster(async (app) => {
      let requestId = newRowId()
      let { roles } = await lookUp(app)
      let question = {
        ...JAN,
        acceptedBy: HANA,
        personId: null,
        requestId,
        roleIds: [roles[1]!.id],
        seenPersonIds: [],
      }
      let accept = async () => {
        let response = await ask(app, 'accept', question)
        assert.equal(response.status, 200)
        assert.equal(response.headers.get('Cache-Control'), 'no-store')
        assert.equal(response.headers.getSetCookie().length, 0)
        return (await response.json()) as AcceptAnswer
      }
      let acceptance = { name: JAN.name, outcome: 'new', roles: [roles[1]!.name] }
      assert.deepEqual(await accept(), { acceptance, isRepeated: false, kind: 'accepted' })
      assert.deepEqual(await accept(), { acceptance, isRepeated: true, kind: 'accepted' })
      assert.deepEqual((await lookUp(app, JAN, requestId)).earlier, {
        acceptance,
        kind: 'accepted',
      })
      let jan = (await createRosterStore(app.database).listPeople()).filter(
        ({ name }) => name === JAN.name,
      )
      assert.equal(jan.length, 1)
      assert.deepEqual(jan[0]?.changedBy, HANA)
    }))

  it('write the name without the invisible character it was sent with', () =>
    withRoster(async (app) => {
      let { roles } = await lookUp(app)
      let response = await ask(app, 'accept', {
        ...JAN,
        acceptedBy: HANA,
        name: 'Jan Ko\u200bvář',
        personId: null,
        requestId: newRowId(),
        roleIds: [roles[1]!.id],
        seenPersonIds: [],
      })
      assert.equal(response.status, 200)
      let people = await createRosterStore(app.database).listPeople()
      assert.equal(people.find(({ emails }) => emails.includes(JAN.email))?.name, JAN.name)
    }))

  it('refuse a person the editor did not see and say when the roster changed', () =>
    withRoster(async (app) => {
      let { people, roles } = await lookUp(app, { ...JAN, name: 'Alžběta Černá' })
      let question = {
        ...JAN,
        acceptedBy: { email: HANA.email, name: null },
        name: 'Alžběta Černá',
        personId: people[0]!.id,
        requestId: newRowId(),
        roleIds: [roles[1]!.id],
        seenPersonIds: [],
      }
      assert.equal((await ask(app, 'accept', question)).status, 400)
      let response = await ask(app, 'accept', { ...question, personId: null })
      assert.deepEqual(await response.json(), { kind: 'changed' })
    }))

  it('answer only so many questions an hour, and count no unsigned one', () =>
    withRoster(async (app) => {
      await ask(app, 'lookup', {}, WEB_SECRET)
      for (let count = 0; count < ENROLMENT_ANSWERS_PER_HOUR; count += 1) await lookUp(app)
      let question = { ...JAN, requestId: newRowId() }
      assert.equal((await ask(app, 'lookup', question)).status, 429)
      assert.equal((await ask(app, 'accept', question)).status, 429)
    }))
})
