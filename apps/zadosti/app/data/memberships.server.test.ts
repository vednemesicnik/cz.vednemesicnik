import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { hashSecret } from '../domain/code.ts'
import { stamp } from '../domain/time.ts'
import type { Database } from 'remix/data-table'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createMembershipStore, type MembershipStore } from './memberships.server.ts'
import { createRequestStore, type RequestStore } from './requests.server.ts'
import {
  codes,
  limitEvents,
  membershipDetails,
  membershipScans,
  requestOutcomes,
  requests,
} from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const EMAIL = 'adam.rezek@external.test'
const DETAILS = { address: 'Květná 12, České Budějovice', birthDate: '2001-05-14', phone: '' }
const SIGNED = { ...DETAILS, firstName: 'Adam', lastName: 'Řezek' }
const BROWSER = { tokenHash: hashSecret('browser') }

describe('the applications for membership', () => {
  let opened: ReturnType<typeof openDatabase>
  let database: Database
  let store: MembershipStore
  let requestStore: RequestStore

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    database = opened.database
    await migrateDatabase(database)
    store = createMembershipStore(database)
    requestStore = createRequestStore(database)
  })

  afterEach(() => opened.close())

  /** Creates an unproved application, as the form does. */
  async function draft(at = AT) {
    let token = newRowId()
    let created = await requestStore.createUnverified(
      {
        codeHash: hashSecret('ABCD2345'),
        contactEmail: EMAIL,
        firstName: 'Adam',
        formKeyHash: null,
        kind: 'membership',
        lastName: 'Řezek',
        membership: DETAILS,
        message: '',
        replacesTokenHash: null,
        role: null,
        scope: '',
        source: null,
        tokenHash: hashSecret(token),
      },
      at,
    )
    assert.ok(created !== null)
    return {
      applicant: { contactEmail: EMAIL, id: created.requestId, kind: 'membership', scope: '' },
      codeId: created.codeId,
    }
  }

  function scan() {
    return { details: SIGNED, id: newRowId(), size: 1000, type: 'application/pdf' as const }
  }

  it('proves the address by the newest code and keeps the application a draft', async () => {
    let { applicant, codeId } = await draft()

    assert.deepEqual(await store.proveAddress(applicant, 'another', AT, BROWSER), {
      outcome: 'stale',
    })
    assert.deepEqual(await store.proveAddress(applicant, codeId, AT, BROWSER), {
      outcome: 'proven',
    })
    // The same code sent again is answered the same.
    assert.deepEqual(await store.proveAddress(applicant, codeId, AT, BROWSER), {
      outcome: 'proven',
    })
    assert.deepEqual((await store.find(applicant.id))?.addressVerifiedAt, AT)
    assert.equal((await database.find(requests, applicant.id))?.verified_at, null)
    assert.notEqual((await database.find(codes, codeId))?.used_at, null)
  })

  it('sends one application, with its declaration, only once the address is proved', async () => {
    let { applicant, codeId } = await draft()
    assert.deepEqual(await store.submit(applicant, scan(), AT, BROWSER), { outcome: 'gone' })
    await store.proveAddress(applicant, codeId, AT, BROWSER)

    let declaration = scan()
    let [first, second] = await Promise.all([
      store.submit(applicant, declaration, AT, BROWSER),
      store.submit(applicant, scan(), AT, BROWSER),
    ])

    assert.equal(first.outcome, 'sent')
    assert.deepEqual(second, { outcome: 'gone' })
    assert.deepEqual(await store.scanIds(), new Set([declaration.id]))
    let kept = await requestStore.findOutcome(BROWSER.tokenHash, AT)
    assert.equal(kept?.outcome, 'sent')
    assert.match(kept?.applicationCode ?? '', /^VDM-[A-Z0-9]{4}-[A-Z0-9]{2}$/)
    assert.equal(
      kept?.applicationCode,
      first.outcome === 'sent' ? first.applicationCode : undefined,
    )
  })

  it('gives way to an application from the address that was sent first', async () => {
    let first = await draft()
    let second = await draft()
    let third = await draft()
    await store.proveAddress(first.applicant, first.codeId, AT, BROWSER)
    await store.proveAddress(second.applicant, second.codeId, AT, BROWSER)
    await store.submit(first.applicant, scan(), AT, BROWSER)
    let later = AT.add({ hours: 1 })

    assert.deepEqual(await store.submit(second.applicant, scan(), later, BROWSER), {
      outcome: 'waiting',
      since: AT,
    })
    assert.deepEqual(await store.proveAddress(third.applicant, third.codeId, later, BROWSER), {
      outcome: 'waiting',
      since: AT,
    })
    assert.equal(await database.count(requests), 1)
    assert.equal(await database.count(membershipDetails), 1)
    assert.equal(await database.count(membershipScans), 1)
  })

  it('corrects and discards a draft, never an application that was sent', async () => {
    let { applicant, codeId } = await draft()
    await store.proveAddress(applicant, codeId, AT, BROWSER)
    let changed = { ...SIGNED, address: 'Lipová 3, Praha', phone: '604 123 456' }

    assert.equal(await store.correct(applicant.id, SIGNED), 'unchanged')
    assert.equal(await store.correct(applicant.id, changed), 'corrected')
    let found = await store.find(applicant.id)
    assert.equal(found?.address, changed.address)
    assert.equal(found?.phone, changed.phone)
    assert.deepEqual(found?.addressVerifiedAt, AT)

    // A sheet printed before the correction does not go with the corrected details.
    assert.deepEqual(await store.submit(applicant, scan(), AT, BROWSER), { outcome: 'corrected' })
    assert.equal(await database.count(membershipScans), 0)

    await store.submit(applicant, { ...scan(), details: changed }, AT, BROWSER)
    assert.equal(await store.correct(applicant.id, SIGNED), 'gone')
    assert.equal(await store.discard(applicant.id), 'gone')
    assert.notEqual(await store.find(applicant.id), null)

    let another = await draft()
    assert.equal(await store.discard(another.applicant.id), 'discarded')
    assert.equal(await store.find(another.applicant.id), null)
  })

  it('closes an application that was sent with everything it holds, once', async () => {
    let { applicant, codeId } = await draft()
    await store.proveAddress(applicant, codeId, AT, BROWSER)
    assert.equal(await store.close(applicant.id), 'gone')
    await store.submit(applicant, scan(), AT, BROWSER)
    // Another from the address gave way to it, in another browser.
    let another = await draft()
    let anotherBrowser = { tokenHash: hashSecret('another browser') }
    await store.proveAddress(
      another.applicant,
      another.codeId,
      AT.add({ minutes: 5 }),
      anotherBrowser,
    )
    assert.equal(await database.count(requestOutcomes), 2)
    for (let key of [EMAIL, 'eva.mala@external.test']) {
      await database.create(limitEvents, { at: stamp(AT), id: newRowId(), key, kind: 'code' })
    }

    assert.deepEqual(await Promise.all([store.close(applicant.id), store.close(applicant.id)]), [
      'closed',
      'gone',
    ])

    for (let table of [requests, membershipDetails, membershipScans, codes, requestOutcomes]) {
      assert.equal(await database.count(table), 0)
    }
    let counted = await database.findMany(limitEvents)
    assert.deepEqual(
      counted.map(({ key }) => key),
      ['eva.mala@external.test'],
    )
  })

  it('keeps an application to the end of its last day for an admission', async () => {
    let sent = await draft()
    await store.proveAddress(sent.applicant, sent.codeId, AT, BROWSER)
    await store.submit(sent.applicant, scan(), AT, BROWSER)
    let started = await draft()

    assert.equal(await store.sweepUnadmitted(Temporal.PlainDate.from('2027-12-01')), 0)
    assert.equal(await store.sweepUnadmitted(Temporal.PlainDate.from('2027-12-02')), 1)

    assert.equal(await store.find(sent.applicant.id), null)
    assert.equal(await database.count(membershipScans), 0)
    // A draft is the hourly sweep's.
    assert.notEqual(await store.find(started.applicant.id), null)
  })

  it('is swept a day after it started, or 30 days after its address was proved', async () => {
    let unproved = await draft()
    let proved = await draft()
    await store.proveAddress(proved.applicant, proved.codeId, AT, BROWSER)
    let sweep = (at: Temporal.Instant) =>
      requestStore.sweepUnverified(at.subtract({ hours: 24 }), at.subtract({ hours: 720 }))

    assert.equal(await sweep(AT.add({ hours: 23 })), 0)
    assert.equal(await sweep(AT.add({ hours: 25 })), 1)
    assert.equal(await store.find(unproved.applicant.id), null)
    assert.equal(await sweep(AT.add({ hours: 719 })), 0)
    assert.equal(await sweep(AT.add({ hours: 721 })), 1)
    assert.equal(await store.find(proved.applicant.id), null)
  })
})
