import { stamp } from '../../domain/time.ts'

/**
 * The address _Vrátit_ posts to: the step's own, with when it was made and what else taking it back
 * needs. In the address, because a toast's form carries no field but the token.
 */
export function undoAddress(
  href: string,
  at: Temporal.Instant,
  rest: Record<string, string> = {},
): string {
  let [path = '', query = ''] = href.split('?')
  let search = new URLSearchParams(query)
  for (let [name, value] of Object.entries(rest)) search.set(name, value)
  search.set('undo', stamp(at))
  return `${path}?${search}`
}
