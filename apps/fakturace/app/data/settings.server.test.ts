import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { describe, it } from 'remix/test'

import { emptyRepository, emptyState } from './test-data.server.ts'
import { openTestStore } from './test-repository.server.ts'

const ADMINISTRATOR = 'marek@vednemesicnik.test'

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
    await createAdministratorStore(database).seedFirst(ADMINISTRATOR, Temporal.Now.instant())

    await Promise.all([
      repository.changeSettings(ADMINISTRATOR, (stored) => ({
        ...stored,
        supplier: { ...stored.supplier, name: 'Nový název' },
      })),
      repository.changeSettings(ADMINISTRATOR, (stored) => ({ ...stored, units: ['výtisk'] })),
    ])

    let { supplier, units } = await repository.getSettings()
    assert.equal(supplier.name, 'Nový název')
    assert.deepEqual(units, ['výtisk'])
  })

  it('changes nothing for somebody who administers no more', async () => {
    let { repository } = await openTestStore(emptyState())
    let before = await repository.getSettings()

    let changed = await repository.changeSettings(ADMINISTRATOR, (stored) => ({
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

    assert.equal(await repository.appointSigner(ADMINISTRATOR, hana.id), 'not-admin')
    assert.equal(await signer(), null)

    await createAdministratorStore(database).seedFirst(ADMINISTRATOR, at)
    assert.equal(await repository.appointSigner(ADMINISTRATOR, 'nobody'), 'gone')
    assert.equal(await repository.appointSigner(ADMINISTRATOR, hana.id), 'appointed')
    assert.equal(await signer(), hana.id)
    assert.equal(await repository.appointSigner(ADMINISTRATOR, null), 'appointed')
    assert.equal(await signer(), null)
  })
})
