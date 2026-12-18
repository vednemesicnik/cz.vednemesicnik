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
})
