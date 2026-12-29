import type { JobWork } from './scheduled-job.ts'

/**
 * The jobs' work with the jobs `fails` names throwing in its place, for an app's fake and its
 * suite. Without `fails` it is the work itself, as in production.
 */
export function failingWork<Key extends string>(
  work: JobWork<Key>,
  fails: ((job: Key) => boolean) | undefined,
): JobWork<Key> {
  if (fails === undefined) return work
  let entries = (Object.keys(work) as Key[]).map((key) => [
    key,
    async (at: Temporal.Instant) => {
      if (fails(key)) throw new Error('The job failed on purpose')
      return work[key](at)
    },
  ])
  return Object.fromEntries(entries) as JobWork<Key>
}
