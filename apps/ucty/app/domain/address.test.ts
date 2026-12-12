import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { proposeAddress } from './address.ts'

describe('the proposed address', () => {
  it('is the names without diacritics, joined by a dot', () => {
    assert.equal(
      proposeAddress('Petr', 'Malý', 'vednemesicnik.test'),
      'petr.maly@vednemesicnik.test',
    )
    assert.equal(
      proposeAddress(' Šárka ', 'Žůrková', 'vednemesicnik.test'),
      'sarka.zurkova@vednemesicnik.test',
    )
  })

  it('joins two surnames with a hyphen', () => {
    assert.equal(
      proposeAddress('Jana', 'Nováková Dvořáková', 'vednemesicnik.test'),
      'jana.novakova-dvorakova@vednemesicnik.test',
    )
    assert.equal(
      proposeAddress('Jana', 'Nováková-Dvořáková', 'vednemesicnik.test'),
      'jana.novakova-dvorakova@vednemesicnik.test',
    )
  })

  it('proposes nothing when a name keeps no letter', () => {
    assert.equal(proposeAddress('Пётр', 'Малый', 'vednemesicnik.test'), null)
    assert.equal(proposeAddress('Petr', 'Malý', ''), null)
  })
})
