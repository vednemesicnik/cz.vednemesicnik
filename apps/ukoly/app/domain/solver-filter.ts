/** Whose tasks a board shows (`11c`): everybody's, nobody's, or anybody's of the chosen people. */
export type SolverFilter = 'all' | 'none' | { ids: readonly string[] }

/** The query parameter the filter lives in, repeated for more people. */
export const SOLVER_PARAMETER = 'solver'

/** Whoever opens the address, so that it can be sent to somebody else. */
const VIEWER = 'me'
const NOBODY = 'none'

export type SolverPerson = { id: string; name: string }

/** A person the filter offers, with how many of the board's tasks choosing them shows. */
export type SolverChoice = SolverPerson & { count: number }

type Solved = { solvers: readonly SolverPerson[] }

const CZECH = new Intl.Collator('cs')

/**
 * The filter an address asks for. `none` holds only alone, and `me` and the viewer's own ID are one
 * person. The IDs are as they came: `knownSolvers()` leaves out who the board does not know.
 */
export function readSolverFilter(parameters: URLSearchParams, viewerId: string): SolverFilter {
  let values = new Set(
    parameters.getAll(SOLVER_PARAMETER).map((value) => (value === VIEWER ? viewerId : value)),
  )
  if (values.size === 1 && values.has(NOBODY)) return 'none'
  let ids = [...values].filter((value) => value !== NOBODY)
  return ids.length === 0 ? 'all' : { ids }
}

/** The filter without the people nobody on the board is; without anybody left it shows everything. */
export function knownSolvers(filter: SolverFilter, known: readonly SolverPerson[]): SolverFilter {
  if (typeof filter === 'string') return filter
  let ids = filter.ids.filter((id) => known.some((person) => person.id === id))
  return ids.length === 0 ? 'all' : { ids }
}

/** Whether the filter is the viewer's own tasks, however the address says it. */
export function isMine(filter: SolverFilter, viewerId: string): boolean {
  return typeof filter !== 'string' && filter.ids.length === 1 && filter.ids[0] === viewerId
}

export function isChosen(filter: SolverFilter, id: string): boolean {
  return typeof filter !== 'string' && filter.ids.includes(id)
}

/** The tasks the filter shows, each once however many of the chosen people have it. */
export function filterTasks<Task extends Solved>(
  tasks: readonly Task[],
  filter: SolverFilter,
): Task[] {
  if (filter === 'all') return [...tasks]
  if (filter === 'none') return tasks.filter(({ solvers }) => solvers.length === 0)
  return tasks.filter(({ solvers }) => solvers.some(({ id }) => filter.ids.includes(id)))
}

/**
 * The people the filter offers: the viewer first, also without a task, then by name whoever has a
 * task on the board and whoever is chosen, since their tasks may have gone in the meantime.
 *
 * @param known Whom the board names beside its solvers; only the chosen of them are offered.
 */
export function solverChoices(
  tasks: readonly Solved[],
  {
    filter,
    known,
    viewer,
  }: { filter: SolverFilter; known: readonly SolverPerson[]; viewer: SolverPerson },
): SolverChoice[] {
  let people = new Map<string, SolverPerson>()
  for (let person of tasks.flatMap(({ solvers }) => solvers)) people.set(person.id, person)
  for (let person of known) {
    if (isChosen(filter, person.id)) people.set(person.id, person)
  }
  people.delete(viewer.id)
  let others = [...people.values()].sort((one, other) => CZECH.compare(one.name, other.name))
  return [viewer, ...others].map(({ id, name }) => ({
    count: filterTasks(tasks, { ids: [id] }).length,
    id,
    name,
  }))
}

/** The value a person is chosen by in the address. */
export function solverValue(id: string, viewerId: string): string {
  return id === viewerId ? VIEWER : id
}

/** What the address of a board with this filter names, one pair for each of the chosen people. */
export function solverParameters(
  filter: SolverFilter,
  viewerId: string,
): [name: string, value: string][] {
  if (filter === 'all') return []
  if (filter === 'none') return [[SOLVER_PARAMETER, NOBODY]]
  return filter.ids.map((id) => [SOLVER_PARAMETER, solverValue(id, viewerId)])
}

/** The query of a board with this filter, empty for everybody's tasks. */
export function solverSearch(filter: SolverFilter, viewerId: string): string {
  let parameters = solverParameters(filter, viewerId)
  return parameters.length === 0 ? '' : `?${new URLSearchParams(parameters)}`
}

/** The query of the viewer's own tasks and of those nobody has. */
export const MINE_SEARCH = `?${SOLVER_PARAMETER}=${VIEWER}`
export const NOBODYS_SEARCH = `?${SOLVER_PARAMETER}=${NOBODY}`

/** The solvers of a task as its card names them: the viewer, then the chosen, then the others. */
export function inCardOrder(
  solvers: readonly SolverPerson[],
  filter: SolverFilter,
  viewerId: string,
): SolverPerson[] {
  let rank = ({ id }: SolverPerson) => (id === viewerId ? 0 : isChosen(filter, id) ? 1 : 2)
  return [...solvers].sort((one, other) => rank(one) - rank(other))
}
