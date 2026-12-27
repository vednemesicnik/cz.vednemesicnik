import { readSolverFilter, type SolverFilter, solverParameters } from './solver-filter.ts'

/*
 * A step of a task taken from its card returns to the board as it was, so its address says that it
 * comes from there and with which filter: `?from=board&solver=me`.
 */

const FROM_PARAMETER = 'from'
const BOARD = 'board'

/** The query of a step the board offers while it shows this filter. */
export function fromBoardSearch(filter: SolverFilter, viewerId: string): string {
  return `?${new URLSearchParams([[FROM_PARAMETER, BOARD], ...solverParameters(filter, viewerId)])}`
}

/** The filter of the board a step was taken from, or `null` for one taken anywhere else. */
export function boardAskedFrom(parameters: URLSearchParams, viewerId: string): SolverFilter | null {
  return parameters.get(FROM_PARAMETER) === BOARD ? readSolverFilter(parameters, viewerId) : null
}
