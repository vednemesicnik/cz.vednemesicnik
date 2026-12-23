import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { RosterPerson } from './roster.ts'
import type { ContributionKind } from './suggestion-rule.ts'
import { type Contribution, newNames, stepsOf, suggest, viewSuggestions } from './suggestions.ts'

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

function day(text: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(text)
}

function person(name: string, emails: string[], isInNewsroom = true): RosterPerson {
  return {
    changedAt: Temporal.Instant.from('2026-11-01T09:00:00Z'),
    changedBy: null,
    confirmedOn: null,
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

  it('takes a name with an invisible character for the same name without it', () => {
    let [suggestion] = suggest({
      contributions: [
        sent('Anna Ve\u200bselá', 'anna.vesela@external.test', 5),
        sent('Anna Veselá', 'anna.vesela@external.test', 2),
      ],
      dismissals: [],
      people: [person('Anna Vese\u00adlá', [])],
    })
    assert.deepEqual(suggestion?.sentNames, ['Anna Veselá'])
    assert.equal(suggestion?.namesakes.length, 1)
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
    let dismissals = [
      {
        at,
        email: 'anna@external.test',
        kind: 'article' as const,
        reason: 'dismissal' as const,
      },
    ]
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
})

describe('a proposal to return', () => {
  let shared = 'benesovi@external.test'
  let filip = { ...person('Filip Beneš', [shared], false), leftOn: day('2025-06-30') }
  let lucie = { ...person('Lucie Benešová', [shared], false), leftOn: day('2026-06-30') }

  it('goes by the name on the roster and says under what other one they sent it', () => {
    let people = [person('Barbora Šimková', ['barbora@external.test'], false)]
    let [suggestion] = suggest({
      ...nothing,
      contributions: [sent('Bára Dvořáková', 'barbora@external.test', 2)],
      people,
    })
    assert.equal(suggestion?.name, 'Barbora Šimková')
    assert.equal(suggestion?.returning, people[0])
    assert.deepEqual(suggestion?.otherNames, ['Bára Dvořáková'])
    assert.deepEqual(newNames(suggestion!), ['Bára Dvořáková'])
    assert.deepEqual(stepsOf(suggestion!), ['return', 'confirm', 'assign'])
  })

  it('finds the one of more whose name alone was sent, whatever the diacritics', () => {
    let [suggestion] = suggest({
      ...nothing,
      contributions: [sent('LUCIE  Benesova', shared, 2)],
      people: [filip, lucie],
    })
    assert.equal(suggestion?.returning, lucie)
    assert.deepEqual(suggestion?.formerHolders, [lucie, filip])
    assert.deepEqual(suggestion?.otherNames, [])
    assert.deepEqual(suggestion?.namesakes, [])
    assert.deepEqual(newNames(suggestion!), [])
  })

  it('leaves the choice to the editor where the names say nobody, or both', () => {
    for (let names of [['Eva Benešová'], ['Lucie Benešová', 'Filip Beneš']]) {
      let [suggestion] = suggest({
        ...nothing,
        contributions: names.map((name, index) => sent(name, shared, 9 - index)),
        people: [lucie, filip],
      })
      assert.equal(suggestion?.returning, null)
      assert.equal(suggestion?.name, names[0])
      assert.deepEqual(suggestion?.formerHolders, [filip, lucie])
      assert.equal(stepsOf(suggestion!)[0], 'return')
    }
  })

  it('comes second only when the name is just somebody else’s on the roster', () => {
    let stepsFor = (name: string, others: RosterPerson[]) =>
      stepsOf(
        suggest({
          ...nothing,
          contributions: [sent(name, shared, 2)],
          people: [lucie, ...others],
        })[0]!,
      )
    let filipElsewhere = person('Filip Beneš', ['filip@external.test'], false)
    let lucieElsewhere = person('Lucie Benešová', ['lucie@vednemesicnik.test'])
    assert.deepEqual(stepsFor('Filip Beneš', [filipElsewhere]), ['assign', 'return', 'confirm'])
    assert.deepEqual(stepsFor('Lucie Benešová', [lucieElsewhere]), ['return', 'assign', 'confirm'])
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

  it('are found by the name on the roster too, though something else was sent', () => {
    let returning = suggest({
      ...nothing,
      contributions: [sent('Bára Dvořáková', 'barbora@external.test', 2)],
      people: [person('Barbora Šimková', ['barbora@external.test'], false)],
    })
    for (let query of ['simkova', 'dvorakova', 'barbora@']) {
      assert.equal(viewSuggestions({ settled: null, waiting: returning }, query).count, 1)
    }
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
