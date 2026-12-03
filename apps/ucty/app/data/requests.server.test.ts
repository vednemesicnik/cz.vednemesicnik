import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { after, before, describe, it } from 'remix/test'

import { hashSecret } from '../domain/code.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import {
  createRequestStore,
  isCodeUsable,
  type NewUnverifiedRequest,
  type RequestStore,
} from './requests.server.ts'

const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')

function newRequest(fields: Partial<NewUnverifiedRequest> = {}): NewUnverifiedRequest {
  return {
    codeHash: hashSecret('K7M29XQP'),
    contactEmail: 'petr.maly@external.test',
    firstName: 'Petr',
    kind: 'member',
    lastName: 'Malý',
    message: '',
    replacesTokenHash: null,
    source: null,
    tokenHash: hashSecret(`token-${Math.random()}`),
    ...fields,
  }
}

let opened: OpenDatabase
let requests: RequestStore

async function count(table: 'codes' | 'requests'): Promise<number> {
  let result = await opened.database.exec(
    table === 'codes'
      ? sql`SELECT count(*) AS n FROM codes`
      : sql`SELECT count(*) AS n FROM requests`,
  )
  return Number(result.rows?.[0]?.['n'])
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
    await requests.createUnverified(first, AT)
    let found = await requests.findUnverified(hashSecret('first'))
    assert.equal(found?.firstName, 'Petr')
    assert.equal(found?.message, '')

    let { requestId } = await requests.createUnverified(
      newRequest({ replacesTokenHash: hashSecret('first'), tokenHash: hashSecret('second') }),
      AT,
    )
    assert.equal(await requests.findUnverified(hashSecret('first')), null)
    assert.equal((await requests.findUnverified(hashSecret('second')))?.id, requestId)
  })

  it('counts only the newest code, until it expires or its attempts run out', async () => {
    let { codeId, requestId } = await requests.createUnverified(newRequest(), AT)
    let newer = await requests.addCode(requestId, hashSecret('NEWER234'), AT.add({ minutes: 1 }))
    let current = await requests.currentCode(requestId)
    assert.notEqual(newer, codeId)
    assert.equal(current?.id, newer)
    assert.equal(current?.sentAt, null)

    await requests.markSent(newer, AT)
    assert.deepEqual((await requests.currentCode(requestId))?.sentAt, AT)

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

  it('gives codes sent at once no more than the five attempts', async () => {
    let { codeId } = await requests.createUnverified(newRequest(), AT)

    let taken = await Promise.all(Array.from({ length: 8 }, () => requests.takeAttempt(codeId, AT)))

    assert.deepEqual(taken.filter((attempt) => attempt !== null).sort(), [1, 2, 3, 4, 5])
  })

  it('neither counts nor verifies a code once a newer one was asked for', async () => {
    let email = 'tomas.kral@external.test'
    let { codeId, requestId } = await requests.createUnverified(
      newRequest({ contactEmail: email }),
      AT,
    )
    await requests.addCode(requestId, hashSecret('NEWER234'), AT)

    assert.equal(await requests.takeAttempt(codeId, AT), null)
    assert.deepEqual(
      await requests.verify({ contactEmail: email, id: requestId }, codeId, null, AT),
      { outcome: 'stale' },
    )
    assert.equal((await requests.currentCode(requestId))?.attempts, 0)
    await opened.database.exec(sql`DELETE FROM requests WHERE id = ${requestId}`)
  })

  it('verifies a request with its proposed address', async () => {
    let request = newRequest({ contactEmail: 'jana.novakova@external.test' })
    let { codeId, requestId } = await requests.createUnverified(request, AT)

    let verification = await requests.verify(
      { contactEmail: request.contactEmail, id: requestId },
      codeId,
      'jana.novakova@vednemesicnik.test',
      AT,
    )

    assert.deepEqual(verification, { outcome: 'sent' })
    assert.equal(await requests.findUnverified(request.tokenHash), null)
    let row = await opened.database.exec(
      sql`SELECT proposed_address, verified_at FROM requests WHERE id = ${requestId}`,
    )
    assert.equal(row.rows?.[0]?.['proposed_address'], 'jana.novakova@vednemesicnik.test')
  })

  it('deletes a second request from a waiting address and says since when the first waits', async () => {
    let second = newRequest({ contactEmail: 'jana.novakova@external.test' })
    let { codeId, requestId } = await requests.createUnverified(second, AT.add({ hours: 24 }))

    let verification = await requests.verify(
      { contactEmail: second.contactEmail, id: requestId },
      codeId,
      null,
      AT.add({ hours: 24 }),
    )

    assert.deepEqual(verification, { outcome: 'waiting', since: AT })
    let row = await opened.database.exec(sql`SELECT id FROM requests WHERE id = ${requestId}`)
    assert.equal(row.rows?.length, 0)
  })

  it('lets one of two codes entered at once through and reads the other as waiting', async () => {
    let email = 'eva.svobodova@external.test'
    let first = await requests.createUnverified(newRequest({ contactEmail: email }), AT)
    let second = await requests.createUnverified(newRequest({ contactEmail: email }), AT)

    let outcomes = await Promise.all([
      requests.verify({ contactEmail: email, id: first.requestId }, first.codeId, null, AT),
      requests.verify({ contactEmail: email, id: second.requestId }, second.codeId, null, AT),
    ])

    assert.deepEqual(outcomes.map((each) => each.outcome).sort(), ['sent', 'waiting'])
  })

  it('keeps a request whose right code is sent twice at once', async () => {
    let email = 'petr.maly@external.test'
    let { codeId, requestId } = await requests.createUnverified(
      newRequest({ contactEmail: email }),
      AT,
    )

    let outcomes = await Promise.all([
      requests.verify({ contactEmail: email, id: requestId }, codeId, null, AT),
      requests.verify({ contactEmail: email, id: requestId }, codeId, null, AT),
    ])

    assert.deepEqual(outcomes, [{ outcome: 'sent' }, { outcome: 'sent' }])
    let row = await opened.database.exec(
      sql`SELECT verified_at FROM requests WHERE id = ${requestId}`,
    )
    assert.equal(row.rows?.length, 1)
  })

  it('answers gone for a request the sweep took before the code', async () => {
    let email = 'tomas.kral@external.test'
    let { codeId, requestId } = await requests.createUnverified(
      newRequest({ contactEmail: email }),
      AT,
    )
    await opened.database.exec(sql`DELETE FROM requests WHERE id = ${requestId}`)

    let verification = await requests.verify(
      { contactEmail: email, id: requestId },
      codeId,
      null,
      AT,
    )

    assert.deepEqual(verification, { outcome: 'gone' })
  })

  it('keeps one waiting request per address in the schema too', async () => {
    let { requestId } = await requests.createUnverified(
      newRequest({ contactEmail: 'jana.novakova@external.test' }),
      AT,
    )
    let error = await opened.database
      .exec(
        sql`UPDATE requests SET verified_at = ${'2026-12-02T08:00:00.000Z'} WHERE id = ${requestId}`,
      )
      .then(
        () => null,
        (reason: unknown) => reason,
      )
    assert.ok(error instanceof Error)
    assert.match(String(error.cause), /UNIQUE constraint failed: requests\.contact_email/)
  })

  it('sweeps unverified requests with their codes, never a verified one', async () => {
    let old = Temporal.Instant.from('2026-11-01T08:00:00Z')
    await requests.createUnverified(newRequest(), old)
    let requestsBefore = await count('requests')
    let codesBefore = await count('codes')

    let deleted = await requests.sweepUnverified(old.add({ seconds: 1 }))

    assert.equal(deleted, 1)
    assert.equal(await count('requests'), requestsBefore - 1)
    assert.equal(await count('codes'), codesBefore - 1)
    // Jana's, Eva's and Petr's requests wait; a sweep long after leaves only them.
    await requests.sweepUnverified(AT.add({ hours: 720 }))
    let left = await opened.database.exec(
      sql`SELECT contact_email FROM requests ORDER BY contact_email`,
    )
    assert.deepEqual(
      (left.rows ?? []).map((row) => row['contact_email']),
      ['eva.svobodova@external.test', 'jana.novakova@external.test', 'petr.maly@external.test'],
    )
  })
})
