import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { matching } from './people-search.ts'

const EVA = { email: 'eva.kralova@vednemesicnik.test', name: 'Eva Králová' }
const CYRIL = { email: 'cyril.vokral@vednemesicnik.test', name: 'Cyril Vokrál' }
const CHARLOTA = { email: 'charlota.kralova@vednemesicnik.test', name: 'Charlota Králová' }
const HANA = { email: 'hana.kralova@vednemesicnik.test', name: 'Hana Králová' }
const NAMELESS = { email: 'recepce@vednemesicnik.test', name: null }
const PEOPLE = [CYRIL, EVA, CHARLOTA, HANA, NAMELESS]

describe('matching', () => {
  it('finds a name without its diacritics, the start of a word before its middle', () => {
    assert.deepEqual(matching(PEOPLE, 'KRAL'), [EVA, HANA, CHARLOTA, CYRIL])
  })

  it('asks for every word, in any order', () => {
    assert.deepEqual(matching(PEOPLE, 'králová ev'), [EVA])
    assert.deepEqual(matching(PEOPLE, 'králová cyril'), [])
  })

  it('finds an address with its dot, and one without a name', () => {
    assert.deepEqual(matching(PEOPLE, 'hana.kral'), [HANA])
    assert.deepEqual(matching(PEOPLE, 'recepce'), [NAMELESS])
  })

  it('looks at the domain only for a word with an @', () => {
    assert.deepEqual(matching(PEOPLE, 'vedne'), [])
    assert.deepEqual(matching(PEOPLE, 'hana.kralova@vedne'), [HANA])
  })

  it('finds nobody for a query of spaces', () => {
    assert.deepEqual(matching(PEOPLE, '  '), [])
  })
})
