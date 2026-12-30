import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { unitsChange } from './units-change.ts'

describe('unitsChange', () => {
  it('says what the list gained and what it lost, one side alone where the other is empty', () => {
    assert.equal(
      unitsChange(['ks', 'balení'], ['ks', 'kurz', 'strana']),
      'Přidáno: kurz, strana; odebráno: balení',
    )
    assert.equal(unitsChange(['ks'], ['ks', 'kurz']), 'Přidáno: kurz')
    assert.equal(unitsChange(['ks', 'kurz'], ['ks']), 'Odebráno: kurz')
  })

  it('says only that the list changed when its units are the same in another order', () => {
    assert.equal(unitsChange(['ks', 'kurz'], ['kurz', 'ks']), 'Změněny měrné jednotky')
  })

  it('names three units and counts the rest', () => {
    let units = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8']
    assert.equal(unitsChange([], units.slice(0, 4)), 'Přidáno: a1, b2, c3 a\u00a01 další')
    assert.equal(unitsChange([], units.slice(0, 7)), 'Přidáno: a1, b2, c3 a\u00a04 další')
    assert.equal(unitsChange([], units), 'Přidáno: a1, b2, c3 a\u00a05 dalších')
  })
})
