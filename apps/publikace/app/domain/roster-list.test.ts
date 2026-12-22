import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  emptyFilter,
  emptyRoster,
  lastChangeLine,
  offWebNote,
  stateChangedToast,
} from './roster-list.ts'

function plain(text: string | null): string | null {
  return text === null ? null : text.replaceAll('\u00a0', ' ')
}

describe('an empty roster', () => {
  it('leads an administrator to the import, others to the administrators', () => {
    assert.equal(emptyRoster({ hasRoles: false, isAdmin: true }).action, 'import')
    assert.equal(emptyRoster({ hasRoles: false, isAdmin: false }).action, 'settings')
  })

  it('leads everybody to the form once the roles are there', () => {
    assert.equal(emptyRoster({ hasRoles: true, isAdmin: false }).action, 'add')
  })
})

describe('an empty filter', () => {
  it('says how many the search finds in the other one', () => {
    let texts = [1, 2, 4, 5].map((former) =>
      plain(emptyFilter('newsroom', 'černá', { former, newsroom: 0 }).text),
    )
    assert.deepEqual(texts, [
      'Mimo redakci odpovídá hledání „černá“ 1 člověk.',
      'Mimo redakci odpovídají hledání „černá“ 2 lidé.',
      'Mimo redakci odpovídají hledání „černá“ 4 lidé.',
      'Mimo redakci odpovídá hledání „černá“ 5 lidí.',
    ])
    assert.equal(
      plain(emptyFilter('former', 'eva', { former: 0, newsroom: 1 }).text),
      'V redakci odpovídá hledání „eva“ 1 člověk.',
    )
  })

  it('offers to drop a search that finds nobody', () => {
    let empty = emptyFilter('former', 'xyz', { former: 0, newsroom: 0 })
    assert.equal(empty.action, 'clear-search')
    assert.equal(plain(empty.title), 'Nikdo takový v soupisce není')
  })

  it('leads to the other one without a search', () => {
    let empty = emptyFilter('newsroom', '', { former: 150, newsroom: 0 })
    assert.equal(plain(empty.title), 'V redakci nikdo není')
    assert.equal(plain(empty.text), 'Mimo redakci je 150 lidí.')
    assert.equal(empty.action, 'show-former')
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
    let roles = [{ id: 'editor', name: 'Redaktorka/redaktor', webLabel: 'Redakce' }]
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
