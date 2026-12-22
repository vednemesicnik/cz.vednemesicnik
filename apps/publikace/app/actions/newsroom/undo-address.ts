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

/** The day in the undo's address; `null` for none and for what is not a day. */
export function readDay(value: string | null): Temporal.PlainDate | null {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  try {
    return Temporal.PlainDate.from(value, { overflow: 'reject' })
  } catch {
    return null
  }
}
