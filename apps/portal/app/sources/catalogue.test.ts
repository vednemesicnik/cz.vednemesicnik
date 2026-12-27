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
    assert.equal(publikace.kinds['issue-progress']?.group, 'progress')
    assert.equal(publikace.kinds['review']?.group, 'waiting')
    assert.equal(publikace.kinds['proofreading']?.group, 'waiting')
    /* The waiting cards count across every open issue, so only the progress card names one. */
    assert.equal(publikace.label, 'Publikace')
    assert.equal(publikace.kinds['issue-progress']?.label, 'Publikace · rozpracované vydání')
    assert.equal(publikace.kinds['review']?.label, undefined)
    assert.equal(publikace.kinds['proofreading']?.label, undefined)
  })

  it('draws Žádosti’s requests in the group of what waits', () => {
    let zadosti = CATALOGUE.find((source) => source.name === 'zadosti')
    assert.equal(zadosti?.kinds['donations']?.group, 'waiting')
    assert.equal(zadosti?.kinds['enrolments']?.group, 'waiting')
    assert.equal(zadosti?.kinds['memberships']?.group, 'waiting')
    assert.equal(zadosti?.kinds['requests']?.group, 'waiting')
    assert.equal(zadosti?.isSlow, false)
  })

  it('asks Schůzky what waits, in the group of what waits, after Publikace and Žádosti', () => {
    let names = CATALOGUE.map((source) => source.name)
    assert.deepEqual(names.slice(0, 3), ['publikace', 'zadosti', 'schuzky'])
    let schuzky = CATALOGUE.find((source) => source.name === 'schuzky')
    assert.ok(schuzky !== undefined)
    assert.equal(schuzky.isSlow, false)
    assert.deepEqual(Object.keys(schuzky.kinds), ['meetings'])
    assert.equal(schuzky.kinds['meetings']?.group, 'waiting')
  })

  it('names Úkoly last, with a person’s tasks waiting and the free ones as progress', () => {
    let ukoly = CATALOGUE.at(-1)!

    assert.equal(ukoly.name, 'ukoly')
    assert.deepEqual(Object.keys(ukoly.kinds).sort(), ['free-tasks', 'my-tasks'])
    assert.equal(ukoly.kinds['my-tasks']?.group, 'waiting')
    assert.equal(ukoly.kinds['free-tasks']?.group, 'progress')
  })
})
