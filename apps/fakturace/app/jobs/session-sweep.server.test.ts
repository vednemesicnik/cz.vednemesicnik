import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { recordSettingsChangesOf } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { people, sessions, signatures as signatureRows } from '../data/schema.generated.ts'
import { customer, emptyState, issued, plan, rendered } from '../data/test-data.server.ts'
import { openTestStore, TEST_PERSON_ID } from '../data/test-repository.server.ts'
import { today } from '../domain/dates.ts'
import { authorOf } from '../domain/person.ts'
import { sweepSessions } from './session-sweep.server.ts'

/* 3:00 on 14 December in Prague. */
const NIGHT = Temporal.Instant.from('2026-12-14T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 20 })

function address(name: string): string {
  return `${name}@vednemesicnik.test`
}

async function addSession(database: Database, name: string, expiresAt: Temporal.Instant) {
  await database.create(sessions, {
    created_at: stamp(LONG_AGO),
    data: '{}',
    email: address(name),
    expires_at: stamp(expiresAt),
    id: `session-of-${name}`,
    last_seen_at: stamp(LONG_AGO),
  })
}

/** The names left of those who signed in, in order. */
async function namesLeft(database: Database): Promise<string[]> {
  let rows = await database.findMany(people, { orderBy: ['email', 'asc'] })
  return rows.map(({ email }) => email.slice(0, email.indexOf('@')))
}

describe('the nightly sweep of sign-ins', () => {
  it('deletes the sessions that expired and keeps the rest', async () => {
    let { database } = await openTestStore(null)
    await addSession(database, 'gone', NIGHT)
    await addSession(database, 'kept', NIGHT.add({ seconds: 1 }))

    await sweepSessions(database, NIGHT)

    let left = await database.findMany(sessions)
    assert.deepEqual(
      left.map(({ id }) => id),
      ['session-of-kept'],
    )
  })

  it('deletes a person nothing keeps, and nobody who set something or is named', async () => {
    let { database, repository, signatures } = await openTestStore(null)
    let ids = new Map<string, string>()
    for (let name of [
      'administering',
      'appointed',
      'expired',
      'nobody',
      'signed-in',
      'signing',
      'worded',
    ]) {
      ids.set(name, (await repository.recordSignIn(address(name), name, LONG_AGO)).id)
    }
    await createAdministratorStore(database).seedFirst(address('administering'), LONG_AGO)
    await addSession(database, 'expired', NIGHT.subtract({ hours: 1 }))
    await addSession(database, 'signed-in', NIGHT.add({ hours: 1 }))
    await repository.savePersonIssuerLabel(ids.get('worded')!, 'Vystavila')
    let key = await signatures.store(new Uint8Array([1]))
    await repository.savePersonSignature(ids.get('signing')!, { fileName: 'podpis.png', key })
    await repository.saveSettings({
      ...(await repository.getSettings()),
      signingPersonId: ids.get('appointed')!,
    })

    await sweepSessions(database, NIGHT)

    assert.deepEqual(await namesLeft(database), [
      'administering',
      'appointed',
      'signed-in',
      'signing',
      'worded',
    ])
  })

  /* A reference the sweep does not know would fail every night's run for good. */
  it('keeps everybody a record names', async () => {
    let { database, repository } = await openTestStore(emptyState())
    async function signedIn(name: string) {
      return repository.recordSignIn(address(name), name, LONG_AGO)
    }
    let by = async (name: string) => authorOf(await signedIn(name))
    await signedIn('nobody')
    let { id: customerId } = await repository.createCustomer(
      customer(),
      await by('customer-created'),
    )
    await repository.updateCustomer(customerId, customer(), await by('customer-updated'))
    let { id: planId } = await repository.createRecurrencePlan(
      customerId,
      plan(),
      await by('rule-created'),
    )
    await repository.updateRecurrencePlan(planId, plan(), await by('rule-updated'))
    await repository.pauseRecurrence(planId, await by('rule-paused'))
    await repository.endRecurrence(planId, await by('rule-ended'))
    let { invoice } = await issued(repository)
    await repository.recordDocumentVersion(
      invoice.id,
      rendered(invoice, { createdBy: await by('version-created') }),
      await by('event'),
    )
    await signedIn('settings')
    await database.transaction((transaction) =>
      recordSettingsChangesOf(transaction, {
        actor: address('settings'),
        at: LONG_AGO,
        changes: [{ field: 'footer', newValue: 'Děkujeme.', oldValue: null }],
      }),
    )

    await sweepSessions(database, NIGHT)

    let left = await database.findMany(people, { orderBy: ['email', 'asc'] })
    assert.deepEqual(
      left.filter(({ id }) => id !== TEST_PERSON_ID).map(({ display_name: name }) => name),
      [
        'customer-created',
        'customer-updated',
        'event',
        'rule-created',
        'rule-ended',
        'rule-paused',
        'rule-updated',
        'settings',
        'version-created',
      ],
    )
  })

  it('leaves somebody whose sign-in is still being finished', async () => {
    let { database, repository } = await openTestStore(null)
    await repository.recordSignIn(address('eva'), 'Eva Malá', NIGHT)

    await sweepSessions(database, NIGHT.add({ seconds: 5 }))

    assert.deepEqual(await namesLeft(database), ['eva'])
  })

  it('keeps an old image that was uploaded again and nobody signs with yet', async () => {
    let { database, signatures } = await openTestStore()
    let key = await signatures.store(new Uint8Array([1]))
    await database.exec(sql`UPDATE signatures SET stored_at = ${stamp(LONG_AGO)}`)
    await signatures.store(new Uint8Array([1]))

    await sweepSessions(database, Temporal.Now.instant())

    assert.notEqual(await signatures.read(key), null)
  })

  it('deletes a signature nothing refers to, and keeps what a person or a document signs with', async () => {
    let { database, repository, signatures } = await openTestStore()
    let { id } = await repository.recordSignIn(address('eva'), 'Eva Malá', LONG_AGO)
    let printed = await signatures.store(new Uint8Array([1]))
    await repository.savePersonSignature(id, { fileName: 'starý.png', key: printed })
    let draft = (await repository.listInvoices(today().year)).find(({ number }) => number === null)
    assert.ok(draft, 'the made-up invoices no longer hold a draft')
    await repository.issueInvoice(draft.id, { displayName: 'Eva Malá', id })
    let current = await signatures.store(new Uint8Array([2]))
    await repository.savePersonSignature(id, { fileName: 'nový.png', key: current })
    let unused = await signatures.store(new Uint8Array([3]))
    let keysLeft = async () => (await database.findMany(signatureRows)).map(({ key }) => key)

    /* An image is stored a moment before anybody signs with it. */
    await sweepSessions(database, Temporal.Now.instant())
    assert.ok((await keysLeft()).includes(unused))

    await database.exec(sql`UPDATE signatures SET stored_at = ${stamp(LONG_AGO)}`)
    await sweepSessions(database, Temporal.Now.instant())

    let kept = await keysLeft()
    assert.ok(kept.includes(printed), 'an issued document lost its signature')
    assert.ok(kept.includes(current), 'a person lost their signature')
    assert.ok(!kept.includes(unused))
  })
})
