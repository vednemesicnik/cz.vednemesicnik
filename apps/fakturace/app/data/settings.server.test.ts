import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { emptyRepository } from './test-data.server.ts'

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
})
