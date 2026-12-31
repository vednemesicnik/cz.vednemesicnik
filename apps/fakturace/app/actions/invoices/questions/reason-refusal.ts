import type { ReasonProblem } from '../../../domain/act-reason.ts'

/** Why the reason of an act was refused, in the act's own words. */
export function reasonRefusal(
  problem: ReasonProblem,
  sentences: { missing: string; tooLong: string },
): { field: string; message: string } {
  return { field: 'reason', message: problem === 'missing' ? sentences.missing : sentences.tooLong }
}
