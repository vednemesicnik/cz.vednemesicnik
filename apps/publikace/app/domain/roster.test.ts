import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  byLastWord,
  isFoundBy,
  isSame,
  ROSTER_PAGE_SIZE,
  type RosterPerson,
  viewRoster,
} from './roster.ts'

function person(name: string, rest: Partial<RosterPerson> = {}): RosterPerson {
  return {
    changedAt: Temporal.Instant.from('2026-12-21T09:00:00Z'),
    changedBy: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
    confirmedOn: null,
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

const ILLUSTRATOR = {
  id: 'illustrator',
  isPreselectedForArticles: false,
  name: 'Ilustrátorka/ilustrátor',
  webLabel: 'Ilustrace',
}

describe('whether two people are the same one', () => {
  let named = (name: string, ...emails: string[]) => ({ emails, name })

  it('takes one name with a shared address, or with none on either side', () => {
    assert.ok(
      isSame(
        named('Jan Říha', 'a@external.test', 'b@external.test'),
        named('Jan Říha', 'b@external.test'),
      ),
    )
    assert.ok(isSame(named('Jan Říha'), named('Jan Říha')))
  })

  it('looks past an invisible character in a name', () => {
    assert.ok(isSame(named('Jan Ří\u200bha'), named('Jan Říha')))
    assert.ok(isSame(named('Jan Říha'), named('Jan Ří\u200dha')))
    assert.ok(!isSame(named('Jan Riha'), named('Jan Říha')))
  })

  it('takes a namesake for somebody else where only one has an address', () => {
    assert.ok(!isSame(named('Jan Říha', 'a@external.test'), named('Jan Říha')))
    assert.ok(!isSame(named('Jan Říha', 'a@external.test'), named('Eva Říha', 'a@external.test')))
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

  it('looks past an invisible character on either side', () => {
    assert.equal(isFoundBy(person('Ondřej Be\u200bneš'), 'beneš'), true)
    assert.equal(isFoundBy(found, 'be\u200bneš'), true)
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
    let view = viewRoster(people, { page: 1, query: 'cerna', state: 'newsroom' })
    assert.deepEqual(view.counts, { former: 1, newsroom: 1 })
    assert.deepEqual(
      view.shown.map(({ name }) => name),
      ['Eva Černá'],
    )
  })

  it('counts everybody without a search', () => {
    assert.deepEqual(viewRoster(people, { page: 1, query: '', state: 'former' }).counts, {
      former: 2,
      newsroom: 1,
    })
  })

  it('shows a page at a time under the counts of the whole list', () => {
    let many = Array.from({ length: ROSTER_PAGE_SIZE + 1 }, (_, index) =>
      person(`Eva ${String.fromCharCode(65 + index)}`),
    )
    let first = viewRoster(many, { page: 1, query: '', state: 'newsroom' })
    assert.equal(first.shown.length, ROSTER_PAGE_SIZE)
    assert.equal(first.pages, 2)
    assert.equal(first.counts.newsroom, ROSTER_PAGE_SIZE + 1)
    let second = viewRoster(many, { page: 2, query: '', state: 'newsroom' })
    assert.deepEqual(
      second.shown.map(({ name }) => name),
      ['Eva U'],
    )
    assert.equal(viewRoster(many.slice(1), { page: 1, query: '', state: 'newsroom' }).pages, 1)
  })

  it('shows the last page for one that is gone, and the first of an empty list', () => {
    let view = viewRoster(people, { page: 3, query: '', state: 'newsroom' })
    assert.equal(view.page, 1)
    assert.equal(view.shown.length, 1)
    let empty = viewRoster([], { page: 3, query: '', state: 'newsroom' })
    assert.deepEqual([empty.page, empty.pages], [1, 1])
  })
})
