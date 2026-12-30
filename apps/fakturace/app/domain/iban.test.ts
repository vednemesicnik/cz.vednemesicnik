import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { groupedIban, isCzechIban, plainIban } from './iban.ts'

describe('an IBAN', () => {
  it('is stored without the spaces a bank writes it with, and written with them', () => {
    let stored = plainIban('cz33 0300 0000 0001 2345 6789')

    assert.equal(stored, 'CZ3303000000000123456789')
    assert.equal(groupedIban(stored), 'CZ33 0300 0000 0001 2345 6789')
  })

  it('is Czech with CZ and 22 digits', () => {
    assert.equal(isCzechIban('CZ3303000000000123456789'), true)
    for (let iban of ['CZ123', 'SK3303000000000123456789', 'CZ330300000000012345678X', '']) {
      assert.equal(isCzechIban(iban), false, iban)
    }
  })
})
