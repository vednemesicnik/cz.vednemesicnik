import { readSolverFilter, type SolverFilter, solverParameters } from './solver-filter.ts'

/*
 * A step of a task taken from a list returns to that list as it was, so its address says where it
 * comes from: `?from=board&solver=me` for the board with its filter, `?from=my` for _Moje úkoly_.
 */

/** The list a step was taken from. */
export type StepOrigin = { filter: SolverFilter; list: 'board' } | { list: 'my' }

const FROM_PARAMETER = 'from'

/** The query of a step the list offers. */
export function stepSearch(origin: StepOrigin, viewerId: string): string {
  let filter = origin.list === 'board' ? solverParameters(origin.filter, viewerId) : []
  return `?${new URLSearchParams([[FROM_PARAMETER, origin.list], ...filter])}`
}

/** The list a step was taken from, or `null` for one taken anywhere else. */
export function stepOrigin(parameters: URLSearchParams, viewerId: string): StepOrigin | null {
  let from = parameters.get(FROM_PARAMETER)
  if (from === 'my') return { list: 'my' }
  return from === 'board' ? { filter: readSolverFilter(parameters, viewerId), list: 'board' } : null
}
