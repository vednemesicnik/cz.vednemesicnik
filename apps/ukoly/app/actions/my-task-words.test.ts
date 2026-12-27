import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { deadlineFact, othersText, takenFact } from './my-task-words.ts'

const TODAY = Temporal.PlainDate.from('2026-12-01')
const AT = Temporal.Instant.from('2026-12-01T10:00:00Z')

function due(day: string | null) {
  let dueOn = day === null ? null : Temporal.PlainDate.from(day)
  let { full, isLate, short } = deadlineFact({ dueOn, state: 'started' }, TODAY)
  return { full: full.replaceAll(NBSP, ' '), isLate, short: short.replaceAll(NBSP, ' ') }
}

describe('what a card of Moje úkoly says (16a, 16c)', () => {
  it('tells the deadline, in words too once it has passed, or that there is none', () => {
    assert.deepEqual(due('2026-12-10'), {
      full: 'do čtvrtka 10. prosince',
      isLate: false,
      short: 'do čt 10. 12.',
    })
    assert.deepEqual(due('2026-11-30'), {
      full: 'do pondělí 30. listopadu · po termínu',
      isLate: true,
      short: 'do po 30. 11. · po termínu',
    })
    assert.deepEqual(due(null), { full: 'bez termínu', isLate: false, short: 'bez termínu' })
  })

  it('names the others who have the task, never the person', () => {
    let jana = { id: 'jana', name: 'Jana Nováková' }
    let eliska = { id: 'eliska', name: 'Eliška Procházková' }
    let tomas = { id: 'tomas', name: 'Tomáš Dvořák' }
    assert.equal(othersText([jana], 'jana'), null)
    assert.equal(othersText([eliska, jana], 'jana'), 'další řešitel: Eliška Procházková')
    assert.equal(
      othersText([eliska, jana, tomas], 'jana'),
      'další řešitelé: Eliška Procházková, Tomáš Dvořák',
    )
  })

  it('tells since when only of a task not started yet', () => {
    let takenAt = Temporal.Instant.from('2026-11-27T10:00:00Z')
    assert.deepEqual(takenFact({ state: 'ready', takenAt }, AT), {
      full: 'řešíte od 27. listopadu',
      short: 'řešíte od 27. 11.',
    })
    assert.equal(takenFact({ state: 'started', takenAt }, AT), null)
  })
})
