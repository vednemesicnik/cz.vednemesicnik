/** What one move did to the order of the sections. */
export type SectionMove =
  | { from: number; kind: 'moved'; name: string; to: number }
  | { kind: 'swapped'; names: readonly [first: string, second: string] }

/** The order as `settings_changes` holds it: the names in JSON, since a name may hold any character. */
export function sectionOrderValue(names: readonly string[]): string {
  return JSON.stringify(names)
}

/**
 * What moved between two orders of the same sections that differ by one move. Of two neighbours that
 * changed places the orders do not tell which one was moved, so both are named, in the order before.
 * The places are counted from one.
 *
 * @param before As `sectionOrderValue()` wrote it, as `after` is.
 */
export function sectionMove(before: string, after: string): SectionMove {
  let old = JSON.parse(before) as string[]
  let current = JSON.parse(after) as string[]
  let first = old.findIndex((name, index) => name !== current[index])
  let last = old.findLastIndex((name, index) => name !== current[index])
  if (last - first === 1) return { kind: 'swapped', names: [old[first]!, old[last]!] }
  return current[last] === old[first]
    ? { from: first + 1, kind: 'moved', name: old[first]!, to: last + 1 }
    : { from: last + 1, kind: 'moved', name: old[last]!, to: first + 1 }
}
