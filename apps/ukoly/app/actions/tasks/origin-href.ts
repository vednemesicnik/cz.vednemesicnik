import { solverSearch } from '../../domain/solver-filter.ts'
import type { StepOrigin } from '../../domain/step-return.ts'
import { routes } from '../../routes.ts'

/** The list a step was taken from, as it was: _Moje úkoly_, or the task's board with its filter. */
export function originHref(origin: StepOrigin, boardKey: string, personId: string): string {
  if (origin.list === 'my') return routes.my.href()
  return routes.board.href({ key: boardKey }) + solverSearch(origin.filter, personId)
}
