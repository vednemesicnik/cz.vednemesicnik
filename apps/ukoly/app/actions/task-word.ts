/** The word after a count of tasks: `1 úkol`, `3 úkoly`, `0 úkolů`, `25 úkolů`. */
export function taskWord(count: number): string {
  if (count === 1) return 'úkol'
  return count > 1 && count < 5 ? 'úkoly' : 'úkolů'
}
