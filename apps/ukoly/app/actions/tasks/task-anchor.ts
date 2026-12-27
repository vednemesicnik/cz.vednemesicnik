/** The id of a task's row or card on the pages of its board, which an address scrolls to. */
export function taskAnchor(number: number): string {
  return `task-${number}`
}
