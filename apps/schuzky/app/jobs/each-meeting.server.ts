import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

/**
 * Runs `work` on each meeting in turn and answers how many it did not manage: those it answers
 * `false` for, and those it throws on, which are reported. One meeting never stops the others.
 */
export async function countUnmanaged(
  keys: readonly string[],
  work: (key: string) => Promise<boolean>,
  { failure, reportError }: { failure: string; reportError: ReportError },
): Promise<number> {
  let unmanaged = 0
  for (let key of keys) {
    try {
      if (!(await work(key))) unmanaged += 1
    } catch (error) {
      unmanaged += 1
      console.error(`[jobs] ${failure}: meeting ${key}`, error)
      reportError(error, 'jobs')
    }
  }
  return unmanaged
}
