import { readSolverFilter, type SolverFilter, solverParameters } from './solver-filter.ts'

/*
 * A step of a task taken from a list returns to that list as it was, so its address says where it
 * comes from: `?from=board&solver=me` for the board with its filter, `?from=my` for _Moje úkoly_.
 * A card dragged on the board adds `by=drag`: the board says of it what became of it (`12b`).
 */

/** The list a step was taken from. */
export type StepOrigin = { filter: SolverFilter; isDrag?: boolean; list: 'board' } | { list: 'my' }

const FROM_PARAMETER = 'from'
const BY_PARAMETER = 'by'
const BY_DRAG = 'drag'

/** The query of a step the list offers. */
export function stepSearch(origin: StepOrigin, viewerId: string): string {
  let parameters: [name: string, value: string][] = [[FROM_PARAMETER, origin.list]]
  if (origin.list === 'board') {
    if (origin.isDrag) parameters.push([BY_PARAMETER, BY_DRAG])
    parameters.push(...solverParameters(origin.filter, viewerId))
  }
  return `?${new URLSearchParams(parameters)}`
}

/** The list a step was taken from, or `null` for one taken anywhere else. */
export function stepOrigin(parameters: URLSearchParams, viewerId: string): StepOrigin | null {
  let from = parameters.get(FROM_PARAMETER)
  if (from === 'my') return { list: 'my' }
  if (from !== 'board') return null
  let origin = { filter: readSolverFilter(parameters, viewerId), list: 'board' } as const
  return parameters.get(BY_PARAMETER) === BY_DRAG ? { ...origin, isDrag: true } : origin
}

/** Whether the step is a card dragged on its board. */
export function isDragged(
  origin: StepOrigin | null,
): origin is Extract<StepOrigin, { list: 'board' }> {
  return origin?.list === 'board' && origin.isDrag === true
}
