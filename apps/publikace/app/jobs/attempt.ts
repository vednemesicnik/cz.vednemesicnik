/** What a thrown error says, for a failure's line in the log and in the run's record. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}

/**
 * Does one piece of the work that must hold up no other: whether it went through, with a line in
 * `failures` when it did not. `what` names it by its ID, never by a name or what it holds.
 */
export async function attempt(
  failures: string[],
  what: string,
  work: () => Promise<unknown>,
): Promise<boolean> {
  try {
    await work()
    return true
  } catch (error) {
    failures.push(`${what}: ${messageOf(error)}`)
    return false
  }
}
