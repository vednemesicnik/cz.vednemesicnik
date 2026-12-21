import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { byLastWord, isFoundBy, rosterName, type RosterPerson, viewRoster } from './roster.ts'

function person(name: string, rest: Partial<RosterPerson> = {}): RosterPerson {
  return {
    changedAt: Temporal.Instant.from('2026-12-21T09:00:00Z'),
    changedBy: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
    emails: [],
    id: name,
    isInNewsroom: true,
    joinedOn: null,
    leftOn: null,
    name,
    roles: [],
    ...rest,
  }
}

const ILLUSTRATOR = { id: 'illustrator', name: 'Ilustrátorka/ilustrátor', webLabel: 'Ilustrace' }

describe('a name on the roster', () => {
  it('has one form of each letter and single spaces', () => {
    assert.equal(rosterName('  Jan \u00a0 Říha '.normalize('NFD')), 'Jan Říha')
  })
})

describe('the order of the roster', () => {
  it('goes by the last word of the name in Czech, then by the whole name', () => {
    let names = ['Petr Chalupa', 'Jan Říha', 'Eva Horáková', 'Adam Horáková', 'Ivo Rada', 'Cyril']
    assert.deepEqual(
      names
        .map((name) => ({ name }))
        .toSorted(byLastWord)
        .map(({ name }) => name),
      ['Cyril', 'Adam Horáková', 'Eva Horáková', 'Petr Chalupa', 'Ivo Rada', 'Jan Říha'],
    )
  })
})

describe('the search of the roster', () => {
  let found = person('Ondřej Beneš', {
    emails: ['ondrej@vednemesicnik.test', 'benes.kresli@external.test'],
    roles: [ILLUSTRATOR],
  })

  it('finds a name, an address or a role without diacritics and case', () => {
    for (let query of ['', 'BENES', 'kresli', 'ilustr', 'ondr ilustr', '@external.test']) {
      assert.equal(isFoundBy(found, query), true, query)
    }
  })

  it('wants every word, and takes the domain only with its at sign', () => {
    for (let query of ['benes fotograf', 'vednemesicnik', 'external.test']) {
      assert.equal(isFoundBy(found, query), false, query)
    }
  })
})

describe('the view of the roster', () => {
  let people = [
    person('Eva Černá'),
    person('Alžběta Černá', { isInNewsroom: false }),
    person('Jan Říha', { isInNewsroom: false }),
  ]

  it('shows one state and counts the matches in both', () => {
    let view = viewRoster(people, { query: 'cerna', state: 'newsroom' })
    assert.deepEqual(view.counts, { former: 1, newsroom: 1 })
    assert.deepEqual(
      view.shown.map(({ name }) => name),
      ['Eva Černá'],
    )
  })

  it('counts everybody without a search', () => {
    assert.deepEqual(viewRoster(people, { query: '', state: 'former' }).counts, {
      former: 2,
      newsroom: 1,
    })
  })
})
