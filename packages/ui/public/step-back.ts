export type StepEntry = Pick<NavigationHistoryEntry, 'sameDocument' | 'url'>

/**
 * Whether the page in the history right before this one is the one a link leads to, so that going
 * back does what the link says. Only within one document: there the runtime asks the server for the
 * page again, while a page of another document may come out of the browser's cache as it was.
 */
export function isStepBack(
  href: string,
  entries: readonly StepEntry[],
  index: number | undefined,
): boolean {
  if (index === undefined || index < 1) return false
  let previous = entries[index - 1]
  return previous?.sameDocument === true && previous.url === href
}
