import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings } from '../data/fixtures.server.ts'
import {
  EMAIL_TEXTS,
  INVOICING,
  ORGANIZATION,
  type Setting,
  type SettingFields,
  submittedFields,
} from './setting.ts'

const STORED = createSeedSettings()

/** The names of the fields a value refuses. */
function refused(setting: Setting, fields: SettingFields): string[] {
  return Object.keys(setting.errorsOf?.(fields) ?? {})
}

describe('a value of the settings', () => {
  it('reads into its own fields, passes them, and writes them back unchanged', () => {
    for (let [key, setting] of Object.entries({
      ...ORGANIZATION,
      ...INVOICING,
      email: EMAIL_TEXTS,
    })) {
      let fields = setting.read(STORED)
      assert.deepEqual(
        Object.keys(fields).toSorted(),
        setting.fields.map(({ name }) => name).toSorted(),
        key,
      )
      assert.deepEqual(refused(setting, fields), [], key)
      assert.deepEqual(setting.change(fields, STORED), STORED, key)
    }
  })

  it('takes of a form its own fields only, trimmed and with the line ends as they are kept', () => {
    let form = new FormData()
    form.set('footer', ' Děkujeme.\r\nVedneměsíčník ')
    form.set('dueDays', '30')

    assert.deepEqual(submittedFields(INVOICING['footer']!, form), {
      footer: 'Děkujeme.\nVedneměsíčník',
    })
  })
})

describe('what a value refuses', () => {
  it('is an empty name, a postcode or a company number of another length, half an e‑mail', () => {
    assert.deepEqual(refused(ORGANIZATION['name']!, { name: '' }), ['name'])
    assert.deepEqual(refused(ORGANIZATION['address']!, { zip: '1234' }), ['zip'])
    assert.deepEqual(refused(ORGANIZATION['address']!, { zip: '000 10' }), [])
    assert.deepEqual(refused(ORGANIZATION['company-number']!, { ico: '123' }), ['ico'])
    assert.deepEqual(refused(ORGANIZATION['contact']!, { email: 'nope' }), ['email'])
  })

  it('is no text the association may leave empty', () => {
    assert.deepEqual(refused(ORGANIZATION['address']!, { city: '', street: '', zip: '' }), [])
    assert.deepEqual(refused(ORGANIZATION['company-number']!, { ico: '' }), [])
    assert.deepEqual(refused(ORGANIZATION['contact']!, { email: '', web: '' }), [])
  })

  it('is a missing IBAN, since the QR code is made of it, and one that is not Czech', () => {
    let account = INVOICING['bank-account']!
    for (let iban of ['', 'CZ123', 'SK3303000000000123456789']) {
      assert.deepEqual(refused(account, { iban }), ['iban'], iban)
    }
    let changed = account.change({ iban: 'cz33 0300 0000 0001 2345 6789' }, STORED)
    assert.equal(changed.supplier.iban, 'CZ3303000000000123456789')
  })

  it('is a payment term that is no whole number of days', () => {
    for (let dueDays of ['0', '-5', '', 'čtrnáct', '1.5']) {
      assert.deepEqual(refused(INVOICING['due-days']!, { dueDays }), ['dueDays'], dueDays)
    }
  })
})
