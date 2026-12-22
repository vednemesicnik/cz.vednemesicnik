import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { hashSecret } from '../domain/code.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createEnrolmentStore, type EnrolmentStore } from './enrolments.server.ts'
import { createRequestStore, type RequestStore } from './requests.server.ts'
import { enrolmentDetails, enrolmentRoles, people, requests as table } from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-08T08:00:00Z')
const ACCEPTANCE = {
  name: 'Jan Kovář',
  outcome: 'returned',
  roles: ['Šéfredaktorka/šéfredaktor', 'Korektorka/korektor'],
} as const

let opened: OpenDatabase
let enrolments: EnrolmentStore
let requests: RequestStore
let personId: string

/** An enrolment whose code was entered at `at`. */
async function waiting(lastName: string, at = AT): Promise<string> {
  let created = await requests.createUnverified(
    {
      codeHash: hashSecret('K7M29XQP'),
      contactEmail: `${lastName}@external.test`,
      enrolment: { phone: '604 123 456' },
      firstName: 'Jan',
      formKeyHash: null,
      kind: 'enrolment',
      lastName,
      message: '',
      replacesTokenHash: null,
      role: null,
      scope: '',
      source: null,
      tokenHash: hashSecret(`token-${lastName}`),
    },
    at,
  )
  assert.ok(created !== null)
  await opened.database.update(table, created.requestId, { verified_at: at.toString() })
  return created.requestId
}

function accept(id: string, at = AT) {
  return requests.decide(
    id,
    { acceptance: { ...ACCEPTANCE, roles: [...ACCEPTANCE.roles] }, kind: 'done' },
    personId,
    at,
  )
}

describe('the enrolments', () => {
  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    enrolments = createEnrolmentStore(opened.database)
    requests = createRequestStore(opened.database)
    personId = newRowId()
    await opened.database.create(people, {
      first_seen_at: AT.toString(),
      display_name: 'Eva Králová',
      email: 'eva.kralova@vednemesicnik.test',
      id: personId,
    })
  })

  afterEach(async () => {
    await opened.close()
  })

  it('keeps what the roster wrote with the decision, the roles in its order', async () => {
    let id = await waiting('Kovář')
    assert.deepEqual(await enrolments.find(id), {
      acceptance: null,
      attemptedAt: null,
      phone: '604 123 456',
    })

    await accept(id)
    assert.deepEqual((await enrolments.find(id))?.acceptance, ACCEPTANCE)
    assert.equal(await enrolments.find(newRowId()), null)
  })

  it('writes no acceptance over a decision somebody made first', async () => {
    let id = await waiting('Kovář')
    await requests.decide(id, { kind: 'declined', reason: 'Je nás dost.' }, personId, AT)
    assert.deepEqual(await accept(id), { outcome: 'decided' })
    assert.equal((await enrolments.find(id))?.acceptance, null)
    assert.equal(await opened.database.count(enrolmentRoles), 0)
  })

  it('lists the longest waiting first, the newest decision first', async () => {
    let first = await waiting('První')
    let second = await waiting('Druhý', AT.add({ hours: 1 }))
    await enrolments.noteAttempt(second, AT.add({ hours: 2 }))
    assert.deepEqual(
      (await enrolments.listByState('waiting')).map((each) => [each.id, each.isUnconfirmed]),
      [
        [first, false],
        [second, true],
      ],
    )

    await accept(first, AT.add({ hours: 3 }))
    await accept(second, AT.add({ hours: 4 }))
    let accepted = await enrolments.listByState('done')
    assert.deepEqual(
      accepted.map(({ id, isUnconfirmed, name, since }) => [
        id,
        isUnconfirmed,
        name,
        since.toString(),
      ]),
      [
        [second, false, 'Jan Druhý', '2026-12-08T12:00:00Z'],
        [first, false, 'Jan První', '2026-12-08T11:00:00Z'],
      ],
    )
    assert.deepEqual(accepted[0]?.roles, ACCEPTANCE.roles)
    assert.deepEqual(await enrolments.listByState('waiting'), [])
    assert.deepEqual(await enrolments.listByState('declined'), [])
  })

  it('clears only the attempt it was asked about, never a newer one', async () => {
    let id = await waiting('Kovar')
    let isUnconfirmed = async () => (await enrolments.listByState('waiting'))[0]?.isUnconfirmed
    let newer = AT.add({ hours: 1 })
    await enrolments.noteAttempt(id, newer)
    await enrolments.clearAttempt(id, AT)
    assert.equal(await isUnconfirmed(), true)
    await enrolments.clearAttempt(id, newer)
    assert.equal(await isUnconfirmed(), false)
  })

  it('lets no name change while the acceptance is unconfirmed, and keeps the one before', async () => {
    let id = await waiting('Kovar')
    let name = { firstName: 'Jan', lastName: 'Kovář', proposedAddress: null }
    await enrolments.noteAttempt(id, AT)
    assert.deepEqual(await requests.correctName(id, name, personId, AT), {
      outcome: 'unconfirmed',
    })

    await enrolments.noteAttempt(id, null)
    assert.deepEqual(await requests.correctName(id, name, personId, AT), { outcome: 'corrected' })
    await enrolments.recordUnconfirmed(id, personId, AT)
    assert.deepEqual(
      (await requests.history(id)).map((event) => [
        event.kind,
        event.kind === 'corrected' ? event.previousName : null,
      ]),
      [
        ['unconfirmed', null],
        ['corrected', 'Jan Kovar'],
      ],
    )
  })

  it('goes whole with its request', async () => {
    let id = await waiting('Kovář')
    await accept(id)
    await opened.database.delete(table, id)
    assert.equal(await opened.database.count(enrolmentDetails), 0)
    assert.equal(await opened.database.count(enrolmentRoles), 0)
  })
})
