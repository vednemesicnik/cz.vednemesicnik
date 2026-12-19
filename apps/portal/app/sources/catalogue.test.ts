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

  it('keeps every real source in the fake catalogue, so the fake app can ask it', () => {
    let fakes = new Set(FAKE_CATALOGUE.map((source) => source.name))
    assert.deepEqual(
      CATALOGUE.filter((source) => !fakes.has(source.name)).map((source) => source.name),
      [],
    )
  })

  it('draws Publikace’s issue as progress, and what waits in Ke kontrole and for proofreading as waiting', () => {
    let publikace = CATALOGUE.find((source) => source.name === 'publikace')
    assert.ok(publikace !== undefined)
    assert.deepEqual(Object.keys(publikace.kinds).sort(), [
      'issue-progress',
      'proofreading',
      'review',
    ])
    assert.equal(publikace.kinds['issue-progress']?.band, 'progress')
    assert.equal(publikace.kinds['review']?.band, 'waiting')
    assert.equal(publikace.kinds['proofreading']?.band, 'waiting')
    /* The waiting cards count across every open issue, so only the progress card names one. */
    assert.equal(publikace.label, 'Publikace')
    assert.equal(publikace.kinds['issue-progress']?.label, 'Publikace · rozpracované vydání')
    assert.equal(publikace.kinds['review']?.label, undefined)
    assert.equal(publikace.kinds['proofreading']?.label, undefined)
  })

  it('draws Účty’s requests in the band of what waits', () => {
    let ucty = CATALOGUE.find((source) => source.name === 'ucty')
    assert.equal(ucty?.kinds['requests']?.band, 'waiting')
    assert.equal(ucty?.isSlow, false)
  })

  it('asks Schůzky what waits, in the band of what waits, after Publikace and Účty', () => {
    let names = CATALOGUE.map((source) => source.name)
    assert.deepEqual(names.slice(0, 3), ['publikace', 'ucty', 'schuzky'])
    let schuzky = CATALOGUE.find((source) => source.name === 'schuzky')
    assert.ok(schuzky !== undefined)
    assert.equal(schuzky.isSlow, false)
    assert.deepEqual(Object.keys(schuzky.kinds), ['meetings'])
    assert.equal(schuzky.kinds['meetings']?.band, 'waiting')
  })
})
