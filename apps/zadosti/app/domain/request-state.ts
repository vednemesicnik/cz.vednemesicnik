/**
 * A request's state comes from its timestamps, never from a column of its own (product § States):
 * _Neověřená_ until the code, _Čeká_ from it, then _Založeno_ or _Zamítnuto_.
 */
export type RequestState = 'declined' | 'done' | 'unverified' | 'waiting'

/** The states a decision ends in. */
export type DecidedState = 'declined' | 'done'

/** The verified states in the order the filter shows them (`20b`). */
export const LISTED_STATES = ['waiting', 'done', 'declined'] as const

export function requestStateOf(times: {
  declinedAt: Temporal.Instant | null
  doneAt: Temporal.Instant | null
  verifiedAt: Temporal.Instant | null
}): RequestState {
  if (times.verifiedAt === null) return 'unverified'
  if (times.doneAt !== null) return 'done'
  if (times.declinedAt !== null) return 'declined'
  return 'waiting'
}

/** The state `?state=` names, `waiting` for anything else (`20b`). */
export function listedStateOf(value: string | null): (typeof LISTED_STATES)[number] {
  return LISTED_STATES.find((state) => state === value) ?? 'waiting'
}
