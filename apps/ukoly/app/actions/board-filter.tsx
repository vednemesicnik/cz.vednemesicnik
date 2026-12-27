import type { Handle } from 'remix/component'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'

import type { BoardTask } from '../data/board-tasks.server.ts'
import type { Board } from '../data/boards.server.ts'
import {
  filterTasks,
  isChosen,
  isMine,
  MINE_SEARCH,
  NOBODYS_SEARCH,
  SOLVER_PARAMETER,
  type SolverFilter,
  type SolverPerson,
  solverChoices,
  solverValue,
} from '../domain/solver-filter.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { peopleText } from './board-page-words.ts'
import { taskWord } from './task-word.ts'

export type BoardFilterProps = {
  board: Board
  filter: SolverFilter
  /** Whom the board names beside its solvers, when the address chooses somebody. */
  known: readonly SolverPerson[]
  person: SignedInPerson
  /** Every task of the board, whatever the filter shows. */
  tasks: readonly BoardTask[]
}

/**
 * Whose tasks the board shows (`11c`, `11g`): everybody's, the person's own, nobody's, or those of
 * the people picked in _Řešitelé_. The person alone is _Moje_, picked or not.
 */
export function BoardFilter(handle: Handle<BoardFilterProps>) {
  return () => {
    let { board, filter, known, person, tasks } = handle.props
    let path = routes.board.href({ key: board.key })
    let mine = isMine(filter, person.id)
    let viewer = { id: person.id, name: person.displayName }
    let choices = solverChoices(tasks, { filter, known, viewer })
    let chosen = choices.filter(({ id }) => isChosen(filter, id))
    return (
      /* A block of its own: as an item of the page's column the row would stretch. */
      <div>
        <StateFilter
          items={[
            { href: path, isActive: filter === 'all', label: 'Všechny' },
            {
              count: filterTasks(tasks, { ids: [person.id] }).length,
              href: path + MINE_SEARCH,
              isActive: mine,
              label: 'Moje',
            },
            {
              count: filterTasks(tasks, 'none').length,
              href: path + NOBODYS_SEARCH,
              isActive: filter === 'none',
              label: 'Bez řešitele',
            },
          ]}
          label="Zobrazit úkoly"
          pick={{
            action: path,
            chosen:
              chosen.length === 0 || mine
                ? undefined
                : {
                    count: filterTasks(tasks, filter).length,
                    countLabel: 'Počet úkolů',
                    text: peopleText(
                      chosen.map(({ id, name }) => (id === person.id ? 'Vy' : name)),
                    ),
                  },
            label: 'Řešitelé',
            name: SOLVER_PARAMETER,
            options: choices.map(({ count, id, name }) => ({
              count,
              countWord: taskWord(count),
              isChosen: isChosen(filter, id),
              label: id === person.id ? `${name} (vy)` : name,
              value: solverValue(id, person.id),
            })),
            submitLabel: 'Zobrazit',
          }}
        />
      </div>
    )
  }
}
