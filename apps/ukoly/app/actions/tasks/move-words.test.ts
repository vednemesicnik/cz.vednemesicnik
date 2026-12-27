import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { movedMessage, type PlainMoveRequest, solverNames } from './move-words.ts'

const MADE = { isBack: false, ok: true, solverCount: 1, version: 2, wasMade: true } as const

function said(move: PlainMoveRequest['move'], changes: Partial<typeof MADE | object> = {}): string {
  return movedMessage(move, '#11', { ...MADE, ...changes }).replaceAll(NBSP, ' ')
}

describe('the toast of a move (13b)', () => {
  it('tells a task just taken on from one the person already has', () => {
    assert.equal(said('take'), 'Teď řešíte úkol #11.')
    assert.equal(said('take', { wasMade: false }), 'Úkol #11 už řešíte.')
  })

  it('says that the task went back, which the last solver did not ask for', () => {
    assert.equal(said('let-go'), 'Úkol #11 už neřešíte.')
    assert.equal(
      said('let-go', { isBack: true, solverCount: 0 }),
      'Úkol #11 už neřešíte a je zpět ve sloupci K řešení.',
    )
  })

  it('says who still has a task that was stopped', () => {
    assert.equal(said('stop'), 'Úkol #11 je zpět ve sloupci K řešení a dál ho řešíte.')
    assert.equal(
      said('stop', { solverCount: 2 }),
      'Úkol #11 je zpět ve sloupci K řešení a všichni ho dál řešíte.',
    )
  })
})

describe('the solvers a question names', () => {
  it('has whoever looks first, as Vy', () => {
    let solvers = [
      { id: 'eliska', name: 'Eliška Procházková', since: Temporal.Now.instant() },
      { id: 'jana', name: 'Jana Nováková', since: Temporal.Now.instant() },
    ]
    assert.equal(solverNames({ solvers }, 'jana'), 'Vy, Eliška Procházková')
    assert.equal(solverNames({ solvers }, 'marie'), 'Eliška Procházková, Jana Nováková')
    assert.equal(solverNames({ solvers: [] }, 'marie'), '')
  })
})
