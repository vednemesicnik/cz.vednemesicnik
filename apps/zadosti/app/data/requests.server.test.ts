import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { hashSecret } from '../domain/code.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import {
  createRequestStore,
  isCodeUsable,
  type NewUnverifiedRequest,
  type RequestStore,
} from './requests.server.ts'
import { codes, people, requests as requestsTable } from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')

function newRequest(fields: Partial<NewUnverifiedRequest> = {}): NewUnverifiedRequest {
  return {
    codeHash: hashSecret('K7M29XQP'),
    contactEmail: 'petr.maly@external.test',
    firstName: 'Petr',
    formKeyHash: null,
    kind: 'account',
    lastName: 'Malý',
    message: '',
    replacesTokenHash: null,
    role: 'member',
    scope: '',
    source: null,
    tokenHash: hashSecret(`token-${Math.random()}`),
    ...fields,
  }
}

let opened: OpenDatabase
let requests: RequestStore

/** Stores an unverified request that has a form key of its own, or none. */
async function store(request: NewUnverifiedRequest, at: Temporal.Instant) {
  let created = await requests.createUnverified(request, at)
  assert.ok(created !== null)
  return created
}

describe('the requests', () => {
  before(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    requests = createRequestStore(opened.database)
  })

  after(async () => {
    await opened.close()
  })

  it('finds an unverified request by its token, and replaces the browser’s earlier one', async () => {
    let first = newRequest({ tokenHash: hashSecret('first') })
    await store(first, AT)
    let found = await requests.findUnverified(hashSecret('first'), 'account')
    assert.equal(found?.firstName, 'Petr')
    assert.equal(found?.message, '')

    let { requestId } = await store(
      newRequest({ replacesTokenHash: hashSecret('first'), tokenHash: hashSecret('second') }),
      AT,
    )
    assert.equal(await requests.findUnverified(hashSecret('first'), 'account'), null)
    assert.equal((await requests.findUnverified(hashSecret('second'), 'account'))?.id, requestId)
  })

  it('counts only the newest code, until it expires or its attempts run out', async () => {
    let { codeId, requestId } = await store(newRequest(), AT)
    let newer = await requests.addCode(requestId, hashSecret('NEWER234'), AT.add({ minutes: 1 }))
    let current = await requests.currentCode(requestId)
    assert.notEqual(newer, codeId)
    assert.equal(current?.id, newer)
    assert.equal(current?.sentAt, null)

    await requests.markSent(newer, AT)
    assert.deepEqual((await requests.currentCode(requestId))?.sentAt, AT)
    assert.equal((await requests.currentCode(requestId))?.sendFailedAt, null)

    let code = (await requests.currentCode(requestId))!
    assert.equal(isCodeUsable(code, AT.add({ minutes: 15 })), true)
    assert.equal(isCodeUsable(code, AT.add({ minutes: 16 })), false)

    assert.equal(await requests.takeAttempt(newer, AT.add({ minutes: 16 })), null)
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      assert.equal(await requests.takeAttempt(newer, AT), attempt)
    }
    assert.equal(await requests.takeAttempt(newer, AT), null)
    assert.equal(isCodeUsable((await requests.currentCode(requestId))!, AT), false)
  })

  it('tells a code the mail service refused from one still on its way', async () => {
    let { requestId } = await store(newRequest(), AT)
    let onItsWay = (await requests.currentCode(requestId))!
    assert.equal(onItsWay.sentAt, null)
    assert.equal(onItsWay.sendFailedAt, null)

    await requests.markSendFailed(onItsWay.id, AT)
    assert.deepEqual((await requests.currentCode(requestId))?.sendFailedAt, AT)
  })

  it('stores one request for a form key sent twice', async () => {
    let formKeyHash = hashSecret('form-key-twice')
    await store(newRequest({ formKeyHash }), AT)
    let before = await opened.database.count(requestsTable)

    assert.equal(await requests.createUnverified(newRequest({ formKeyHash }), AT), null)
    assert.equal(await opened.database.count(requestsTable), before)
  })

  it('stores two requests sent at once, each in its own transaction', async () => {
    let before = await opened.database.count(requestsTable)
    let created = await Promise.all([
      requests.createUnverified(newRequest(), AT),
      requests.createUnverified(newRequest({ contactEmail: 'jana.nova@external.test' }), AT),
    ])

    assert.ok(created.every((each) => each !== null))
    assert.equal(await opened.database.count(requestsTable), before + 2)
  })

  it('gives codes sent at once no more than the five attempts', async () => {
    let { codeId } = await store(newRequest(), AT)

    let taken = await Promise.all(Array.from({ length: 8 }, () => requests.takeAttempt(codeId, AT)))

    assert.deepEqual(taken.filter((attempt) => attempt !== null).sort(), [1, 2, 3, 4, 5])
  })

  it('neither counts nor verifies a code once a newer one was asked for', async () => {
    let email = 'tomas.kral@external.test'
    let { codeId, requestId } = await store(newRequest({ contactEmail: email }), AT)
    await requests.addCode(requestId, hashSecret('NEWER234'), AT)

    assert.equal(await requests.takeAttempt(codeId, AT), null)
    assert.deepEqual(
      await requests.verify(
        { contactEmail: email, id: requestId, kind: 'account', scope: '' },
        codeId,
        null,
        AT,
      ),
      { outcome: 'stale' },
    )
    assert.equal((await requests.currentCode(requestId))?.attempts, 0)
    await opened.database.delete(requestsTable, requestId)
  })

  it('takes the code written last as the newest, whatever its ID', async () => {
    let email = 'marta.cerna@external.test'
    let { requestId } = await store(newRequest({ contactEmail: email }), AT)
    /* The later code's ID sorts first, so only the order of writing tells them apart. */
    let [earlier, later] = ['czzzzzzzzzzzzzzzzzzzzzzz', 'caaaaaaaaaaaaaaaaaaaaaaa']
    for (let id of [earlier, later]) {
      await opened.database.create(codes, {
        code_hash: hashSecret(id),
        created_at: '2026-12-01T08:00:00.000Z',
        expires_at: '2026-12-01T08:15:00.000Z',
        id,
        request_id: requestId,
      })
    }

    assert.equal((await requests.currentCode(requestId))?.id, later)
    assert.equal(await requests.takeAttempt(earlier, AT), null)
    assert.equal(await requests.takeAttempt(later, AT), 1)
    assert.deepEqual(
      await requests.verify(
        { contactEmail: email, id: requestId, kind: 'account', scope: '' },
        earlier,
        null,
        AT,
      ),
      { outcome: 'stale' },
    )
    await opened.database.delete(requestsTable, requestId)
  })

  it('verifies a request with its proposed address', async () => {
    let request = newRequest({ contactEmail: 'jana.novakova@external.test' })
    let { codeId, requestId } = await store(request, AT)

    let verification = await requests.verify(
      { contactEmail: request.contactEmail, id: requestId, kind: 'account', scope: '' },
      codeId,
      'jana.novakova@vednemesicnik.test',
      AT,
    )

    assert.deepEqual(verification, { isNew: true, outcome: 'sent', verifiedAt: AT })
    assert.equal(await requests.findUnverified(request.tokenHash, 'account'), null)
    let row = await opened.database.find(requestsTable, requestId)
    assert.equal(row?.proposed_address, 'jana.novakova@vednemesicnik.test')
  })

  it('deletes a second request from a waiting address and says since when the first waits', async () => {
    let second = newRequest({ contactEmail: 'jana.novakova@external.test' })
    let { codeId, requestId } = await store(second, AT.add({ hours: 24 }))

    let verification = await requests.verify(
      { contactEmail: second.contactEmail, id: requestId, kind: 'account', scope: '' },
      codeId,
      null,
      AT.add({ hours: 24 }),
    )

    assert.deepEqual(verification, { outcome: 'waiting', since: AT })
    assert.equal(await opened.database.find(requestsTable, requestId), null)
  })

  it('binds the request a form key created to a new token, until its code is entered', async () => {
    let email = 'martin.dvorak@external.test'
    let request = newRequest({ contactEmail: email, formKeyHash: hashSecret('form-key') })
    let { codeId, requestId } = await store(request, AT)

    let resumed = await requests.resumeByFormKey(
      hashSecret('form-key'),
      hashSecret('new-token'),
      'account',
    )

    assert.equal(resumed?.id, requestId)
    assert.equal(await requests.findUnverified(request.tokenHash, 'account'), null)
    assert.equal((await requests.findUnverified(hashSecret('new-token'), 'account'))?.id, requestId)
    assert.equal(
      await requests.resumeByFormKey(hashSecret('another-key'), hashSecret('t'), 'account'),
      null,
    )

    await requests.verify(
      { contactEmail: email, id: requestId, kind: 'account', scope: '' },
      codeId,
      null,
      AT,
    )
    assert.equal(
      await requests.resumeByFormKey(hashSecret('form-key'), hashSecret('t'), 'account'),
      null,
    )
  })

  it('keeps what the code ended in for the browser’s token, for an hour', async () => {
    let email = 'lucie.cerna@external.test'
    let first = await store(newRequest({ contactEmail: email }), AT)
    await requests.verify(
      { contactEmail: email, id: first.requestId, kind: 'account', scope: '' },
      first.codeId,
      null,
      AT,
      {
        applicationCode: null,
        donationYear: null,
        source: 'schuzky',
        tokenHash: hashSecret('first-browser'),
      },
    )
    let later = AT.add({ minutes: 10 })
    let second = await store(newRequest({ contactEmail: email }), later)
    await requests.verify(
      { contactEmail: email, id: second.requestId, kind: 'account', scope: '' },
      second.codeId,
      null,
      later,
      {
        applicationCode: null,
        donationYear: null,
        source: null,
        tokenHash: hashSecret('second-browser'),
      },
    )

    assert.deepEqual(await requests.findOutcome(hashSecret('first-browser'), later), {
      applicationCode: null,
      donationYear: null,
      email,
      outcome: 'sent',
      since: AT,
      source: 'schuzky',
    })
    assert.deepEqual(await requests.findOutcome(hashSecret('second-browser'), later), {
      applicationCode: null,
      donationYear: null,
      email,
      outcome: 'waiting',
      since: AT,
      source: null,
    })
    assert.equal(
      await requests.findOutcome(hashSecret('first-browser'), AT.add({ minutes: 61 })),
      null,
    )
    assert.equal(await requests.findOutcome(hashSecret('nobody'), later), null)
  })

  it('lets one of two codes entered at once through and reads the other as waiting', async () => {
    let email = 'eva.svobodova@external.test'
    let first = await store(newRequest({ contactEmail: email }), AT)
    let second = await store(newRequest({ contactEmail: email }), AT)

    let outcomes = await Promise.all([
      requests.verify(
        { contactEmail: email, id: first.requestId, kind: 'account', scope: '' },
        first.codeId,
        null,
        AT,
      ),
      requests.verify(
        { contactEmail: email, id: second.requestId, kind: 'account', scope: '' },
        second.codeId,
        null,
        AT,
      ),
    ])

    assert.deepEqual(outcomes.map((each) => each.outcome).sort(), ['sent', 'waiting'])
  })

  it('keeps a request whose right code is sent twice at once', async () => {
    let email = 'petr.maly@external.test'
    let { codeId, requestId } = await store(newRequest({ contactEmail: email }), AT)

    let outcomes = await Promise.all([
      requests.verify(
        { contactEmail: email, id: requestId, kind: 'account', scope: '' },
        codeId,
        null,
        AT,
      ),
      requests.verify(
        { contactEmail: email, id: requestId, kind: 'account', scope: '' },
        codeId,
        null,
        AT,
      ),
    ])

    assert.deepEqual(outcomes, [
      { isNew: true, outcome: 'sent', verifiedAt: AT },
      { isNew: false, outcome: 'sent', verifiedAt: AT },
    ])
    assert.notEqual(await opened.database.find(requestsTable, requestId), null)
  })

  it('marks nothing for a code the sweep took while its e-mail was on the way', async () => {
    let { codeId, requestId } = await store(newRequest(), AT)
    await opened.database.delete(requestsTable, requestId)

    await requests.markSent(codeId, AT)
    await requests.markSendFailed(codeId, AT)
    await requests.markDecisionMailed(requestId, AT)

    assert.equal(await requests.currentCode(requestId), null)
  })

  it('answers gone for a request the sweep took before the code', async () => {
    let email = 'tomas.kral@external.test'
    let { codeId, requestId } = await store(newRequest({ contactEmail: email }), AT)
    await opened.database.delete(requestsTable, requestId)

    let verification = await requests.verify(
      { contactEmail: email, id: requestId, kind: 'account', scope: '' },
      codeId,
      null,
      AT,
    )

    assert.deepEqual(verification, { outcome: 'gone' })
  })

  it('keeps one waiting request per kind and address in the schema too', async () => {
    let { requestId } = await store(newRequest({ contactEmail: 'jana.novakova@external.test' }), AT)
    let error = await opened.database
      .update(requestsTable, requestId, { verified_at: '2026-12-02T08:00:00.000Z' })
      .then(
        () => null,
        (reason: unknown) => reason,
      )
    assert.ok(error instanceof Error)
    assert.match(
      String(error.cause),
      /UNIQUE constraint failed: requests\.kind, requests\.contact_email/,
    )
  })

  it('sweeps unverified requests with their codes, never a verified one', async () => {
    let old = Temporal.Instant.from('2026-11-01T08:00:00Z')
    await store(newRequest(), old)
    let requestsBefore = await opened.database.count(requestsTable)
    let codesBefore = await opened.database.count(codes)

    let deleted = await requests.sweepUnverified(old.add({ seconds: 1 }), old)

    assert.equal(deleted, 1)
    assert.equal(await opened.database.count(requestsTable), requestsBefore - 1)
    assert.equal(await opened.database.count(codes), codesBefore - 1)
    // The verified requests wait; a sweep long after leaves only them.
    await requests.sweepUnverified(AT.add({ hours: 720 }), AT)
    let left = await opened.database.findMany(requestsTable, {
      orderBy: ['contact_email', 'asc'],
    })
    assert.deepEqual(
      left.map((row) => row.contact_email),
      [
        'eva.svobodova@external.test',
        'jana.novakova@external.test',
        'lucie.cerna@external.test',
        'martin.dvorak@external.test',
        'petr.maly@external.test',
      ],
    )
  })
})

describe('the requests as the administrator reads them', () => {
  let deciderId = ''

  /** A request that waits from `at`, with its proposed address. */
  async function waiting(
    fields: Partial<NewUnverifiedRequest>,
    at: Temporal.Instant,
  ): Promise<string> {
    let request = newRequest(fields)
    let { codeId, requestId } = await store(request, at)
    await requests.verify(
      { contactEmail: request.contactEmail, id: requestId, kind: 'account', scope: '' },
      codeId,
      'petr.maly@vednemesicnik.test',
      at,
    )
    return requestId
  }

  before(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    requests = createRequestStore(opened.database)
    deciderId = newRowId()
    await opened.database.create(people, {
      display_name: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      first_seen_at: '2026-11-30T08:00:00.000Z',
      id: deciderId,
    })
  })

  after(async () => {
    await opened.close()
  })

  it('sums up no waiting request as a count of 0 and no time', async () => {
    assert.deepEqual(await requests.waitingSummary('account'), { count: 0, oldestAt: null })
  })

  it('lists the waiting requests oldest first, never an unverified one, and counts them', async () => {
    let later = await waiting({ contactEmail: 'jana.novakova@external.test' }, AT.add({ hours: 2 }))
    let earlier = await waiting({ contactEmail: 'petr.maly@external.test' }, AT)
    let { requestId: unverified } = await store(
      newRequest({ contactEmail: 'eva.svobodova@external.test' }),
      AT,
    )
    /* No step decides an unverified request; the lists keep it out even so. */
    await opened.database.update(requestsTable, unverified, {
      done_at: '2026-12-02T08:00:00.000Z',
    })

    let listed = await requests.listByState('account', 'waiting')

    assert.deepEqual(
      listed.map((request) => request.id),
      [earlier, later],
    )
    assert.deepEqual(await requests.countByState('account'), { declined: 0, done: 0, waiting: 2 })
    assert.deepEqual(await requests.waitingSummary('account'), { count: 2, oldestAt: AT })
    assert.deepEqual(await requests.listByState('account', 'done'), [])
  })

  it('lists the decided requests with the newest decision first', async () => {
    let ids: string[] = []
    for (let name of ['prvni', 'druha', 'treti']) {
      ids.push(await waiting({ contactEmail: `${name}@external.test` }, AT))
    }
    let [first, second, third] = ids as [string, string, string]
    await requests.decide(second, { kind: 'done' }, deciderId, AT.add({ hours: 1 }))
    await requests.decide(first, { kind: 'done' }, deciderId, AT.add({ hours: 2 }))
    /* At the same moment as the one before, and written after it. */
    await requests.decide(third, { kind: 'done' }, deciderId, AT.add({ hours: 2 }))

    assert.deepEqual(
      (await requests.listByState('account', 'done')).map(({ id }) => id),
      [third, first, second],
    )
    for (let id of ids) await opened.database.delete(requestsTable, id)
  })

  it('keeps each kind of request to its own list, count, summary and waiting address', async () => {
    let email = 'iva.mala@external.test'
    let other = newRowId()
    await opened.database.create(requestsTable, {
      contact_email: email,
      created_at: '2026-11-30T08:00:00.000Z',
      first_name: 'Iva',
      id: other,
      kind: 'test',
      last_name: 'Malá',
      verified_at: '2026-11-30T08:00:00.000Z',
    })
    let before = await requests.waitingSummary('account')

    let account = await waiting({ contactEmail: email }, AT)

    assert.deepEqual(
      (await requests.listByState('test', 'waiting')).map((request) => request.id),
      [other],
    )
    assert.ok(!(await requests.listByState('account', 'waiting')).some(({ id }) => id === other))
    assert.equal((await requests.countByState('test')).waiting, 1)
    assert.deepEqual(await requests.waitingSummary('test'), {
      count: 1,
      oldestAt: Temporal.Instant.from('2026-11-30T08:00:00Z'),
    })
    assert.equal((await requests.waitingSummary('account')).count, before.count + 1)
    assert.equal((await requests.waitingCounts()).get('test'), 1)
    assert.deepEqual(await requests.waitingSince(email, 'account'), AT)
    assert.equal((await requests.findVerified(account))?.kind, 'account')
    assert.equal((await requests.findVerified(other))?.role, null)
    await opened.database.delete(requestsTable, other)
  })

  it('finds a verified request with its state, and none that is unverified', async () => {
    let id = await waiting({ contactEmail: 'tomas.kral@external.test', source: 'schuzky' }, AT)
    let { requestId } = await store(newRequest({ contactEmail: 'ondrej.cerny@external.test' }), AT)

    let found = await requests.findVerified(id)

    assert.equal(found?.state, 'waiting')
    assert.equal(found?.source, 'schuzky')
    assert.equal(found?.message, '')
    assert.equal(found?.decision, null)
    assert.deepEqual(found?.verifiedAt, AT)
    assert.equal(await requests.findVerified(requestId), null)
    assert.equal(await requests.findVerified(newRowId()), null)
  })

  it('corrects the name while the request waits and writes who did it', async () => {
    let id = await waiting({ contactEmail: 'lucie.dvorakova@external.test', lastName: 'Mlaý' }, AT)
    let name = {
      firstName: 'Petr',
      lastName: 'Malý',
      proposedAddress: 'petr.maly@vednemesicnik.test',
    }

    let corrected = await requests.correctName(id, name, deciderId, AT.add({ hours: 1 }))
    let unchanged = await requests.correctName(id, name, deciderId, AT.add({ hours: 2 }))

    assert.deepEqual(corrected, { outcome: 'corrected' })
    assert.deepEqual(unchanged, { outcome: 'unchanged' })
    assert.equal((await requests.findVerified(id))?.lastName, 'Malý')
    assert.deepEqual(
      (await requests.history(id)).map((event) => ({ ...event, id: '' })),
      [
        {
          administrator: { email: null, name: 'Marie Horáková' },
          at: AT.add({ hours: 1 }),
          id: '',
          kind: 'corrected',
          previousName: null,
        },
      ],
    )
  })

  it('adds the address of who did it once somebody else has the same name', async () => {
    let id = await waiting({ contactEmail: 'tereza.kralova@external.test' }, AT)
    await requests.decide(id, { kind: 'declined', reason: 'Neznáme.' }, deciderId, AT)
    let decider = await opened.database.find(people, deciderId)
    let namesake = newRowId()
    await opened.database.create(people, {
      display_name: decider!.display_name,
      email: 'marie.horakova.ml@vednemesicnik.test',
      first_seen_at: AT.toString(),
      id: namesake,
    })

    let named = { email: decider!.email, name: 'Marie Horáková' }
    let [event] = await requests.history(id)
    assert.deepEqual(event?.kind === 'declined' && event.administrator, named)
    assert.deepEqual((await requests.findVerified(id))?.decision?.by, named)
    await opened.database.delete(people, namesake)
  })

  it('tells the history of one moment last first', async () => {
    let id = await waiting({ contactEmail: 'hana.tomanova@external.test' }, AT)
    let name = { firstName: 'Hana', lastName: 'Tomanová', proposedAddress: null }
    await requests.correctName(id, name, deciderId, AT)
    await requests.decide(id, { kind: 'declined', reason: 'Neznáme.' }, deciderId, AT)
    await requests.recordMailFailed(id, 'declined', AT)

    assert.deepEqual(
      (await requests.history(id)).map((event) => event.kind),
      ['mail_failed', 'declined', 'corrected'],
    )
  })

  it('leaves the name of a decided request, and of none that is verified', async () => {
    let before = await requests.waitingSummary('account')
    let id = await waiting({ contactEmail: 'karel.novy@external.test' }, AT)
    let decidedAt = Temporal.Instant.from('2026-12-02T08:00:00Z')
    await requests.decide(id, { kind: 'done' }, deciderId, decidedAt)
    /* A decided request no longer waits. */
    assert.deepEqual(await requests.waitingSummary('account'), before)
    let name = { firstName: 'Karel', lastName: 'Starý', proposedAddress: null }

    assert.deepEqual(await requests.correctName(id, name, deciderId, AT), {
      outcome: 'decided',
    })
    assert.deepEqual(await requests.correctName(newRowId(), name, deciderId, AT), {
      outcome: 'gone',
    })
    let found = await requests.findVerified(id)
    assert.equal(found?.state, 'done')
    assert.equal(found?.lastName, 'Malý')
    assert.equal((await requests.countByState('account')).done, 1)
  })

  it('marks a waiting request done, once, and stores no address', async () => {
    let id = await waiting({ contactEmail: 'pavel.zeleny@external.test' }, AT)
    let decidedAt = AT.add({ hours: 3 })

    let recorded = await requests.decide(id, { kind: 'done' }, deciderId, decidedAt)
    let second = await requests.decide(
      id,
      { kind: 'declined', reason: 'Pozdě.' },
      deciderId,
      decidedAt.add({ hours: 1 }),
    )

    assert.deepEqual(recorded, { outcome: 'recorded' })
    assert.deepEqual(second, { outcome: 'decided' })
    let found = await requests.findVerified(id)
    assert.equal(found?.state, 'done')
    assert.deepEqual(found?.decision, {
      at: decidedAt,
      by: { email: null, name: 'Marie Horáková' },
      kind: 'done',
      mailedAt: null,
    })
    let stored = await opened.database.find(requestsTable, id)
    assert.equal(stored?.created_address, null)
    assert.deepEqual(
      (await requests.history(id)).map((event) => ({ ...event, id: '' })),
      [
        {
          administrator: { email: null, name: 'Marie Horáková' },
          at: decidedAt,
          id: '',
          kind: 'done',
        },
      ],
    )
  })

  it('declines a waiting request with the reason as typed, and frees the address', async () => {
    let id = await waiting({ contactEmail: 'olga.bila@external.test' }, AT)
    let reason = 'Účet dostávají jen členové.\nNapište nám, až se přihlásíte.'

    let recorded = await requests.decide(
      id,
      { kind: 'declined', reason },
      deciderId,
      AT.add({ hours: 1 }),
    )
    let again = await waiting({ contactEmail: 'olga.bila@external.test' }, AT.add({ hours: 2 }))

    assert.deepEqual(recorded, { outcome: 'recorded' })
    let found = await requests.findVerified(id)
    assert.equal(found?.state, 'declined')
    assert.deepEqual(found?.decision, {
      at: AT.add({ hours: 1 }),
      by: { email: null, name: 'Marie Horáková' },
      kind: 'declined',
      mailedAt: null,
      reason,
    })
    assert.equal((await requests.findVerified(again))?.state, 'waiting')
    assert.deepEqual(
      await requests.decide(newRowId(), { kind: 'declined', reason }, deciderId, AT),
      { outcome: 'gone' },
    )
  })

  it('stamps the decision e-mail once, and never on a waiting request', async () => {
    let decided = await waiting({ contactEmail: 'jiri.modry@external.test' }, AT)
    let open = await waiting({ contactEmail: 'hana.seda@external.test' }, AT)
    await requests.decide(decided, { kind: 'declined', reason: 'Ne.' }, deciderId, AT)

    await requests.markDecisionMailed(decided, AT.add({ minutes: 1 }))
    await requests.markDecisionMailed(decided, AT.add({ minutes: 5 }))
    await requests.markDecisionMailed(open, AT.add({ minutes: 1 }))

    assert.deepEqual(
      (await requests.findVerified(decided))?.decision?.mailedAt,
      AT.add({ minutes: 1 }),
    )
    assert.equal((await requests.findVerified(open))?.decision, null)
  })

  it('writes a failed notice into the history, with nobody', async () => {
    let id = await waiting({ contactEmail: 'alena.mala@external.test' }, AT)

    await requests.recordMailFailed(id, 'notice', AT)

    assert.deepEqual(
      (await requests.history(id)).map((event) => ({ ...event, id: '' })),
      [{ at: AT, id: '', kind: 'mail_failed', mail: 'notice' }],
    )
  })

  it('tells since when an address waits, and nothing for one that does not', async () => {
    let waitingSince = AT.add({ hours: 5 })
    await waiting({ contactEmail: 'ondrej.cerny@external.test' }, waitingSince)
    let done = await waiting({ contactEmail: 'lenka.hola@external.test' }, AT)
    let declined = await waiting({ contactEmail: 'tomas.dvorak@external.test' }, AT)
    await store(newRequest({ contactEmail: 'anna.vesela@external.test' }), AT)
    await requests.decide(done, { kind: 'done' }, deciderId, AT)
    await requests.decide(declined, { kind: 'declined', reason: 'Neznáme.' }, deciderId, AT)

    assert.deepEqual(
      await requests.waitingSince(' Ondrej.Cerny@External.test ', 'account'),
      waitingSince,
    )
    for (let email of [
      'lenka.hola@external.test',
      'tomas.dvorak@external.test',
      'anna.vesela@external.test',
      'nikdo@external.test',
    ]) {
      assert.equal(await requests.waitingSince(email, 'account'), null, email)
    }
  })
})

describe('the decided requests as they age', () => {
  let deciderId = ''

  before(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    requests = createRequestStore(opened.database)
    deciderId = newRowId()
    await opened.database.create(people, {
      display_name: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      first_seen_at: '2026-11-30T08:00:00.000Z',
      id: deciderId,
    })
  })

  after(async () => {
    await opened.close()
  })

  it('deletes the requests decided before the cut-off, with their history, and keeps the rest', async () => {
    let ids: Array<string> = []
    for (let contactEmail of ['stary@external.test', 'novy@external.test', 'ceka@external.test']) {
      let request = newRequest({ contactEmail })
      let { codeId, requestId } = await store(request, AT)
      await requests.verify(
        { contactEmail, id: requestId, kind: 'account', scope: '' },
        codeId,
        null,
        AT,
      )
      ids.push(requestId)
    }
    let [old, recent, open] = ids as [string, string, string]
    await requests.decide(old, { kind: 'declined', reason: 'Ne.' }, deciderId, AT)
    await requests.decide(recent, { kind: 'done' }, deciderId, AT.add({ hours: 2 }))

    let deleted = await requests.sweepDecided(AT.add({ hours: 1 }))

    assert.equal(deleted, 1)
    assert.equal(await requests.findVerified(old), null)
    assert.deepEqual(await requests.history(old), [])
    assert.equal((await requests.findVerified(recent))?.state, 'done')
    assert.equal((await requests.findVerified(open))?.state, 'waiting')
  })
})
