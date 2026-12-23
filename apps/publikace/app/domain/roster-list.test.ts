import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  emptyFilter,
  type EmptyRoster,
  emptyRoster,
  lastChangeLine,
  offWebNote,
  searchResultText,
  stateChangedToast,
} from './roster-list.ts'
import type { RosterFilter } from './roster.ts'

function plain(text: string | null): string | null {
  return text === null ? null : text.replaceAll('\u00a0', ' ')
}

function actionsOf({ actions }: EmptyRoster): string[] {
  return actions.map(({ action }) => action)
}

describe('an empty roster', () => {
  it('leads an administrator to the first role, others to the administrators', () => {
    let actions = (isAdmin: boolean) =>
      actionsOf(emptyRoster({ hasRoles: false, hasSuggestions: false, isAdmin }))
    assert.deepEqual(actions(true), ['add-role'])
    assert.deepEqual(actions(false), ['settings'])
  })

  it('leads everybody to the form once the roles are there, and to whoever is proposed', () => {
    let actions = (hasSuggestions: boolean) =>
      actionsOf(emptyRoster({ hasRoles: true, hasSuggestions, isAdmin: false }))
    assert.deepEqual(actions(false), ['add'])
    assert.deepEqual(actions(true), ['add', 'show-suggested'])
  })
})

describe('an empty filter', () => {
  it('says how many the search finds in the other one', () => {
    let texts = [1, 2, 4, 5].map((former) =>
      plain(emptyFilter('newsroom', 'černá', { former, newsroom: 0, suggested: 0 }).text),
    )
    assert.deepEqual(texts, [
      'Mimo redakci odpovídá hledání „černá“ 1 člověk.',
      'Mimo redakci odpovídají hledání „černá“ 2 lidé.',
      'Mimo redakci odpovídají hledání „černá“ 4 lidé.',
      'Mimo redakci odpovídá hledání „černá“ 5 lidí.',
    ])
    assert.equal(
      plain(emptyFilter('former', 'eva', { former: 0, newsroom: 1, suggested: 0 }).text),
      'V redakci odpovídá hledání „eva“ 1 člověk.',
    )
  })

  it('says of every other filter the search has somebody in, in their order', () => {
    let empty = emptyFilter('former', 'nová', { former: 0, newsroom: 1, suggested: 3 })
    assert.equal(plain(empty.title), 'Mimo redakci nikdo takový není')
    assert.equal(
      plain(empty.text),
      'V redakci odpovídá hledání „nová“ 1 člověk. Hledání odpovídají i 3 návrhy.',
    )
    assert.deepEqual(actionsOf(empty), ['show-newsroom', 'show-suggested'])

    let alone = emptyFilter('newsroom', 'nová', { former: 0, newsroom: 0, suggested: 5 })
    assert.equal(plain(alone.text), 'Hledání „nová“ odpovídá 5 návrhů.')
    let suggested = emptyFilter('suggested', 'nová', { former: 2, newsroom: 0, suggested: 0 })
    assert.equal(plain(suggested.title), 'Žádný návrh neodpovídá hledání')
    assert.deepEqual(actionsOf(suggested), ['show-former'])
  })

  it('says who will be proposed when nobody is', () => {
    let empty = emptyFilter('suggested', '', { former: 4, newsroom: 7, suggested: 0 })
    assert.equal(empty.title, 'Žádný návrh nečeká')
    assert.deepEqual(empty.actions, [])
  })

  it('offers to drop a search that finds nobody', () => {
    let empty = emptyFilter('former', 'xyz', { former: 0, newsroom: 0, suggested: 0 })
    assert.deepEqual(actionsOf(empty), ['clear-search'])
    assert.equal(plain(empty.title), 'Nikdo takový v soupisce není')
  })

  it('leads to the other one without a search', () => {
    let empty = emptyFilter('newsroom', '', { former: 150, newsroom: 0, suggested: 3 })
    assert.equal(plain(empty.title), 'V redakci nikdo není')
    assert.equal(plain(empty.text), 'Mimo redakci je 150 lidí.')
    assert.deepEqual(actionsOf(empty), ['show-former'])
  })
})

describe('the result of a search for a screen reader', () => {
  let counts = { former: 1, newsroom: 7, suggested: 2 }

  let heard = (
    filter: RosterFilter,
    query: string,
    found: Partial<Record<RosterFilter, number>> = {},
  ) => plain(searchResultText(filter, query, { ...counts, ...found }))

  it('is how many the open filter shows', () => {
    assert.equal(heard('newsroom', 'nov'), '7 lidí v redakci.')
    assert.equal(heard('former', 'nov'), '1 člověk mimo redakci.')
    assert.equal(heard('suggested', 'nov'), '2 návrhy.')
    assert.equal(heard('newsroom', '', { newsroom: 42 }), '42 lidí v redakci.')
  })

  it('is where else somebody is when the filter has nobody', () => {
    assert.equal(
      heard('newsroom', 'nov', { newsroom: 0 }),
      'V redakci nikdo. Mimo redakci 1 člověk. 2 návrhy.',
    )
    assert.equal(
      heard('suggested', 'nov', { former: 0, newsroom: 3, suggested: 0 }),
      'Žádný návrh. V redakci 3 lidé.',
    )
  })

  it('is that nobody is anywhere, or that a filter without a search is empty', () => {
    let nobody = { former: 0, newsroom: 0, suggested: 0 }
    assert.equal(heard('former', 'nov', nobody), 'Nikdo takový v soupisce není.')
    assert.equal(heard('suggested', 'nov', nobody), 'Žádný návrh. Nikdo takový v soupisce není.')
    assert.equal(heard('former', '', { former: 0 }), 'Mimo redakci nikdo není.')
    assert.equal(heard('suggested', '', { suggested: 0 }), 'Žádný návrh nečeká.')
  })
})

describe('what the web shows of a person', () => {
  it('is said of a change of the state by the roles', () => {
    let toast = (state: 'former' | 'newsroom', hasRoles: boolean) =>
      plain(stateChangedToast('Jan Říha', state, hasRoles))
    assert.equal(toast('former', true), 'Jan Říha je mimo redakci. Jméno z webu zmizí do hodiny.')
    assert.equal(toast('former', false), 'Jan Říha je mimo redakci.')
    assert.equal(
      toast('newsroom', true),
      'Jan Říha je v redakci. Jméno se na webu zobrazí do hodiny.',
    )
    assert.equal(
      toast('newsroom', false),
      'Jan Říha je v redakci. Aby se jméno zobrazilo na webu, přidejte roli.',
    )
  })

  it('is said in the form only of whom the web leaves out', () => {
    let roles = [
      {
        id: 'editor',
        isPreselectedForArticles: true,
        name: 'Redaktorka/redaktor',
        webLabel: 'Redakce',
      },
    ]
    assert.equal(offWebNote({ isInNewsroom: true, roles }), null)
    assert.equal(
      plain(offWebNote({ isInNewsroom: true, roles: [] })),
      'Bez role se jméno na webu nezveřejňuje.',
    )
    assert.equal(
      plain(offWebNote({ isInNewsroom: false, roles })),
      'Jména lidí mimo redakci se na webu nezveřejňují.',
    )
  })
})

describe('the last change', () => {
  it('names who made it, by the address where there is no name', () => {
    let at = Temporal.Instant.from('2026-12-03T10:00:00Z')
    let email = 'marie@vednemesicnik.test'
    assert.equal(
      lastChangeLine(at, { email, name: 'Marie Horáková' }),
      'Poslední změna 3. 12. 2026 · Marie Horáková',
    )
    assert.equal(lastChangeLine(at, { email, name: null }), `Poslední změna 3. 12. 2026 · ${email}`)
  })

  it('says the day alone once whoever made it was erased', () => {
    let at = Temporal.Instant.from('2026-12-03T10:00:00Z')
    assert.equal(lastChangeLine(at, null), 'Poslední změna 3. 12. 2026')
  })
})
