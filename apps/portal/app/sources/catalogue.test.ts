import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { FAKE_CATALOGUE } from '../fake-sources.server.ts'
import { CATALOGUE, SOURCE_NAME } from './catalogue.ts'

describe('the catalogue of sources', () => {
  it('names every source once, in letters and digits its variables can carry', () => {
    for (let catalogue of [CATALOGUE, FAKE_CATALOGUE]) {
      let names = catalogue.map((source) => source.name)
      assert.ok(
        names.every((name) => SOURCE_NAME.test(name)),
        names.join(', '),
      )
      assert.equal(new Set(names).size, names.length)
    }
  })

  it('asks Schůzky what waits, in the band of what waits, after Publikace', () => {
    let names = CATALOGUE.map((source) => source.name)
    assert.ok(names.indexOf('schuzky') > names.indexOf('publikace'))
    let schuzky = CATALOGUE.find((source) => source.name === 'schuzky')
    assert.ok(schuzky !== undefined)
    assert.equal(schuzky.isSlow, false)
    assert.deepEqual(Object.keys(schuzky.kinds), ['meetings'])
    assert.equal(schuzky.kinds['meetings']?.band, 'waiting')
  })
})
