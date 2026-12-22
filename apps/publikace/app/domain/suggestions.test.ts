import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { RosterPerson } from './roster.ts'
import {
  type Contribution,
  type ContributionKind,
  suggest,
  suggestedSince,
  viewSuggestions,
} from './suggestions.ts'

let sentCount = 0

function sent(
  name: string,
  email: string,
  day: number,
  kind: ContributionKind = 'article',
): Contribution {
  sentCount += 1
  let base = {
    at: Temporal.Instant.from('2026-12-01T09:00:00Z').add({ hours: 24 * (day - 1) }),
    email,
    id: `sent-${sentCount}`,
    issueName: 'VDM_2027_1',
    name,
    title: 'Den, kdy škola ztichla',
  }
  return kind === 'article'
    ? { ...base, articleId: 'article', kind }
    : { ...base, articleId: 'article', count: 2, groupId: null, kind, signatures: [] }
}

function person(name: string, emails: string[], isInNewsroom = true): RosterPerson {
  return {
    changedAt: Temporal.Instant.from('2026-11-01T09:00:00Z'),
    changedBy: null,
    emails,
    id: name,
    isInNewsroom,
    joinedOn: null,
    leftOn: null,
    name,
    roles: [],
  }
}

let nothing = { dismissals: [], people: [] }

describe('who is proposed for the roster', () => {
  it('is one proposal for an address however it was typed, the last contribution first', () => {
    let [suggestion, ...others] = suggest({
      ...nothing,
      contributions: [
        sent('Anna Veselá', ' Anna.Vesela@external.test ', 2),
        sent('Anna  Veselá', 'anna.vesela@external.test', 5, 'artworks'),
        sent('Filip Beneš', 'anna.vesela@external.test', 3),
      ],
    })
    assert.equal(others.length, 0)
    assert.equal(suggestion?.email, 'anna.vesela@external.test')
    assert.equal(suggestion?.name, 'Anna Veselá')
    assert.deepEqual(suggestion?.otherNames, ['Filip Beneš'])
    assert.deepEqual(suggestion?.kinds, ['article', 'artworks'])
    assert.equal(suggestion?.contributions[0]?.kind, 'artworks')
    assert.equal(suggestion?.id, suggestion?.contributions[0]?.id)
  })

  it('leaves out whoever has the address on the roster, in the newsroom or not', () => {
    let contributions = [sent('Anna Veselá', 'anna@external.test', 1)]
    for (let isInNewsroom of [true, false]) {
      let people = [
        person('Anna Nováková', ['jina@external.test', 'anna@external.test'], isInNewsroom),
      ]
      assert.deepEqual(suggest({ ...nothing, contributions, people }), [])
    }
  })

  it('names the people on the roster of any of its names, whatever the diacritics', () => {
    let people = [
      person('Barbora Simkova', ['b@external.test'], false),
      person('Klára Dvořáková', []),
      person('Hana Šimková', []),
    ]
    let [suggestion] = suggest({
      ...nothing,
      contributions: [
        sent('Barbora Šimková', 'spolecna@external.test', 2),
        sent('Klára Dvořáková', 'spolecna@external.test', 1),
      ],
      people,
    })
    assert.deepEqual(
      suggestion?.namesakes.map(({ name }) => name),
      ['Klára Dvořáková', 'Barbora Simkova'],
    )
  })

  it('is not asked about again for the kind of contribution that was dismissed', () => {
    let at = Temporal.Instant.from('2026-12-03T09:00:00Z')
    let dismissals = [{ at, email: 'anna@external.test', kind: 'article' as const }]
    let article = sent('Anna Veselá', 'anna@external.test', 9)
    assert.deepEqual(suggest({ contributions: [article], dismissals, people: [] }), [])
    let artworks = sent('Anna Veselá', 'Anna@external.test', 10, 'artworks')
    let [suggestion] = suggest({ contributions: [article, artworks], dismissals, people: [] })
    assert.deepEqual(suggestion?.contributions, [artworks])
    assert.deepEqual(suggestion?.kinds, ['artworks'])
  })

  it('stands by the day of the last contribution, one day by the surname', () => {
    let suggestions = suggest({
      ...nothing,
      contributions: [
        sent('Petr Dlouhý', 'petr@external.test', 4),
        sent('Anna Veselá', 'anna@external.test', 6),
        sent('Ema Bílá', 'ema@external.test', 4),
      ],
    })
    assert.deepEqual(
      suggestions.map(({ name }) => name),
      ['Anna Veselá', 'Ema Bílá', 'Petr Dlouhý'],
    )
  })

  it('counts twelve calendar months back', () => {
    let since = suggestedSince(Temporal.Instant.from('2028-02-29T10:00:00Z'))
    assert.equal(since.toString(), '2027-02-28T10:00:00Z')
  })
})

describe('the proposals a search shows', () => {
  let waiting = suggest({
    ...nothing,
    contributions: [
      sent('Anna Veselá', 'anna@external.test', 6),
      sent('Filip Beneš', 'anna@external.test', 5),
      sent('Petr Dlouhý', 'petr@external.test', 3),
    ],
  })
  let [settled] = suggest({
    ...nothing,
    contributions: [sent('Ema Bílá', 'ema@external.test', 4)],
  })

  it('are found by any of the names and by the address', () => {
    let namesOf = (query: string) =>
      viewSuggestions({ settled: null, waiting }, query).shown.map(
        ({ suggestion }) => suggestion.name,
      )
    assert.deepEqual(namesOf('benes'), ['Anna Veselá'])
    assert.deepEqual(namesOf('petr@'), ['Petr Dlouhý'])
    assert.deepEqual(namesOf('nikdo'), [])
  })

  it('keep the one just dismissed at its place and leave it out of the count', () => {
    let view = viewSuggestions({ settled: settled ?? null, waiting }, '')
    assert.equal(view.count, 2)
    assert.deepEqual(
      view.shown.map(({ isSettled, suggestion }) => [suggestion.name, isSettled]),
      [
        ['Anna Veselá', false],
        ['Ema Bílá', true],
        ['Petr Dlouhý', false],
      ],
    )
  })
})
