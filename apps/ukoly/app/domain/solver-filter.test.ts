import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  filterTasks,
  inCardOrder,
  isMine,
  knownSolvers,
  readSolverFilter,
  solverChoices,
} from './solver-filter.ts'

const JANA = { id: 'jana', name: 'Jana Nováková' }
const CYRIL = { id: 'cyril', name: 'Cyril Hájek' }
const CENEK = { id: 'cenek', name: 'Čeněk Malý' }
const DANA = { id: 'dana', name: 'Dana Bílá' }

const TASKS = [
  { solvers: [], title: 'Volný' },
  { solvers: [CENEK, JANA], title: 'Společný' },
  { solvers: [CYRIL], title: 'Cyrilův' },
]

function read(query: string) {
  return readSolverFilter(new URLSearchParams(query), JANA.id)
}

function titles(query: string): string[] {
  return filterTasks(TASKS, read(query)).map(({ title }) => title)
}

describe('the filter by solver (11c)', () => {
  it('reads the viewer, nobody and people out of the address', () => {
    assert.equal(read(''), 'all')
    assert.equal(read('solver=none'), 'none')
    assert.deepEqual(read('solver=me'), { ids: ['jana'] })
    assert.deepEqual(read('solver=me&solver=cyril&solver=jana&solver=cyril'), {
      ids: ['jana', 'cyril'],
    })
  })

  it('holds nobody only alone', () => {
    assert.equal(read('solver=none&solver=none'), 'none')
    assert.deepEqual(read('solver=none&solver=cyril'), { ids: ['cyril'] })
  })

  it('leaves out whom the board does not know, and shows everything when nobody is left', () => {
    let known = [JANA, CYRIL]
    assert.deepEqual(knownSolvers(read('solver=cyril&solver=x'), known), { ids: ['cyril'] })
    assert.equal(knownSolvers(read('solver=x&solver='), known), 'all')
    assert.equal(knownSolvers('none', known), 'none')
  })

  it('takes the viewer alone for their own tasks, not in company', () => {
    assert.equal(isMine(read('solver=jana'), JANA.id), true)
    assert.equal(isMine(read('solver=me&solver=cyril'), JANA.id), false)
    assert.equal(isMine('none', JANA.id), false)
  })

  it('shows the tasks of anybody chosen, each once', () => {
    assert.deepEqual(titles(''), ['Volný', 'Společný', 'Cyrilův'])
    assert.deepEqual(titles('solver=none'), ['Volný'])
    assert.deepEqual(titles('solver=me&solver=cenek'), ['Společný'])
    assert.deepEqual(titles('solver=me&solver=cyril'), ['Společný', 'Cyrilův'])
  })

  it('offers the viewer first, then solvers in the Czech order, each with their tasks', () => {
    let choices = solverChoices(TASKS, { filter: 'all', known: [DANA], viewer: JANA })
    assert.deepEqual(
      choices.map(({ count, name }) => [name, count]),
      [
        ['Jana Nováková', 1],
        ['Cyril Hájek', 1],
        ['Čeněk Malý', 1],
      ],
    )
  })

  it('keeps a chosen person whose tasks are gone, and the viewer without any', () => {
    let choices = solverChoices([], {
      filter: { ids: ['dana'] },
      known: [DANA, CYRIL],
      viewer: JANA,
    })
    assert.deepEqual(
      choices.map(({ count, id }) => [id, count]),
      [
        ['jana', 0],
        ['dana', 0],
      ],
    )
  })

  it('names the viewer first on a card, then the chosen', () => {
    let named = inCardOrder([DANA, CENEK, CYRIL, JANA], { ids: ['cyril'] }, JANA.id)
    assert.deepEqual(
      named.map(({ id }) => id),
      ['jana', 'cyril', 'dana', 'cenek'],
    )
  })
})
