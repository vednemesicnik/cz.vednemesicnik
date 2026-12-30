import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { Database } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { emptyRepository, emptyState } from './test-data.server.ts'
import {
  addTestAdministrator,
  openTestStore,
  TEST_ADMINISTRATOR,
} from './test-repository.server.ts'

/** The recorded values alone, newest first. */
async function recorded(database: Database) {
  let changes = await createSettingsChangeStore(database).all()
  return changes.map(({ field, newValue, oldValue }) => ({ field, newValue, oldValue }))
}

describe('settings', () => {
  it('round-trips a change', async () => {
    let repository = await emptyRepository()
    let settings = await repository.getSettings()

    await repository.saveSettings({
      ...settings,
      supplier: { ...settings.supplier, name: 'Nový název' },
    })

    assert.equal((await repository.getSettings()).supplier.name, 'Nový název')
  })

  it('is not mutable through a returned object', async () => {
    let repository = await emptyRepository()
    let settings = await repository.getSettings()
    settings.supplier.iban = 'CZ0000000000000000000000'

    assert.notEqual((await repository.getSettings()).supplier.iban, 'CZ0000000000000000000000')
  })

  it('round-trips the unit code list, order and all', async () => {
    // Order is part of the value: it is the order the MJ select offers, and the
    // first entry is what a new line starts with.
    let repository = await emptyRepository()
    let settings = await repository.getSettings()

    await repository.saveSettings({ ...settings, units: ['hod', 'ks', 'výtisk'] })

    assert.deepEqual((await repository.getSettings()).units, ['hod', 'ks', 'výtisk'])
  })

  it('stores the code list cleaned, so two spellings cannot both be offered', async () => {
    let repository = await emptyRepository()
    let settings = await repository.getSettings()

    await repository.saveSettings({ ...settings, units: [' ks ', 'Ks', '', 'hod'] })

    assert.deepEqual((await repository.getSettings()).units, ['ks', 'hod'])
  })

  it('does not let a returned code list be edited in place', async () => {
    let repository = await emptyRepository()
    let settings = await repository.getSettings()
    settings.units.push('vymyšlená')

    assert.ok(!(await repository.getSettings()).units.includes('vymyšlená'))
  })

  it('keeps both of two sections saved at once', async () => {
    let { database, repository } = await openTestStore(emptyState())
    await addTestAdministrator(database)

    await Promise.all([
      repository.changeSettings(TEST_ADMINISTRATOR, (stored) => ({
        ...stored,
        supplier: { ...stored.supplier, name: 'Nový název' },
      })),
      repository.changeSettings(TEST_ADMINISTRATOR, (stored) => ({ ...stored, units: ['výtisk'] })),
    ])

    let { supplier, units } = await repository.getSettings()
    assert.equal(supplier.name, 'Nový název')
    assert.deepEqual(units, ['výtisk'])
  })

  it('changes nothing for somebody who administers no more', async () => {
    let { repository } = await openTestStore(emptyState())
    let before = await repository.getSettings()

    let changed = await repository.changeSettings(TEST_ADMINISTRATOR, (stored) => ({
      ...stored,
      units: ['výtisk'],
    }))

    assert.equal(changed, null)
    assert.deepEqual(await repository.getSettings(), before)
  })

  it('appoint a signer for an administrator alone, and nobody who does not exist', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let at = Temporal.Now.instant()
    let hana = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', at)
    let signer = async () => (await repository.getSettings()).signingPersonId

    assert.equal(await repository.appointSigner(TEST_ADMINISTRATOR, hana.id), 'not-admin')
    assert.equal(await signer(), null)

    await addTestAdministrator(database, at)
    assert.equal(await repository.appointSigner(TEST_ADMINISTRATOR, 'nobody'), 'gone')
    assert.equal(await repository.appointSigner(TEST_ADMINISTRATOR, hana.id), 'appointed')
    assert.equal(await signer(), hana.id)
    assert.equal(await repository.appointSigner(TEST_ADMINISTRATOR, null), 'appointed')
    assert.equal(await signer(), null)
  })
})

describe('a change of settings', () => {
  it('records each field that changed, under whoever changed it', async () => {
    let { database, repository } = await openTestStore(emptyState())
    await addTestAdministrator(database)
    let changes = createSettingsChangeStore(database)
    let before = await repository.getSettings()

    let save = (accountNumber: string) =>
      repository.changeSettings(TEST_ADMINISTRATOR, (stored) => ({
        ...stored,
        invoice: { ...stored.invoice, qrOnInvoice: !before.invoice.qrOnInvoice },
        supplier: { ...stored.supplier, accountNumber },
      }))
    await save('111/0000')
    await save('222/0000')
    await save('222/0000')

    assert.deepEqual(
      (await changes.all()).map(({ by, field, newValue, oldValue }) => ({
        by: by.name,
        field,
        newValue,
        oldValue,
      })),
      [
        {
          by: 'Marek Hrubý',
          field: 'account-number',
          newValue: '222/0000',
          oldValue: '111/0000',
        },
        {
          by: 'Marek Hrubý',
          field: 'account-number',
          newValue: '111/0000',
          oldValue: before.supplier.accountNumber || null,
        },
        {
          by: 'Marek Hrubý',
          field: 'payment-qr',
          newValue: before.invoice.qrOnInvoice ? 'no' : 'yes',
          oldValue: before.invoice.qrOnInvoice ? 'yes' : 'no',
        },
      ],
    )
  })

  it('stays whole when its record fails', async () => {
    let { database, repository } = await openTestStore(emptyState())
    /* Administers without a row in `people`, which nobody signed in can. */
    await createAdministratorStore(database).seedFirst(TEST_ADMINISTRATOR, Temporal.Now.instant())
    let before = await repository.getSettings()

    await assert.rejects(
      repository.changeSettings(TEST_ADMINISTRATOR, (stored) => ({ ...stored, units: ['kurz'] })),
    )
    assert.deepEqual(await repository.getSettings(), before)
  })

  it('records who signs by address, and only when it is somebody else', async () => {
    let { database, repository } = await openTestStore(emptyState())
    await addTestAdministrator(database)
    let at = Temporal.Now.instant()
    let hana = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', at)

    await repository.appointSigner(TEST_ADMINISTRATOR, hana.id)
    await repository.appointSigner(TEST_ADMINISTRATOR, hana.id)
    await repository.appointSigner(TEST_ADMINISTRATOR, null)

    assert.deepEqual(await recorded(database), [
      { field: 'signer', newValue: null, oldValue: 'hana@vednemesicnik.test' },
      { field: 'signer', newValue: 'hana@vednemesicnik.test', oldValue: null },
    ])
  })

  it('records the removal of somebody else’s signature, never of one’s own', async () => {
    let { database, repository, signatures } = await openTestStore(emptyState())
    await addTestAdministrator(database)
    let at = Temporal.Now.instant()
    let hana = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', at)
    let marek = await repository.recordSignIn(TEST_ADMINISTRATOR, 'Marek Hrubý', at)
    let key = await signatures.store(new Uint8Array([1, 2, 3]))
    for (let { id } of [hana, marek]) {
      await repository.savePersonSignature(id, { fileName: 'podpis.png', key })
      await repository.removeSignature(TEST_ADMINISTRATOR, id)
      await repository.removeSignature(TEST_ADMINISTRATOR, id)
    }

    assert.deepEqual(await recorded(database), [
      { field: 'signature', newValue: null, oldValue: 'hana@vednemesicnik.test' },
    ])
  })
})
