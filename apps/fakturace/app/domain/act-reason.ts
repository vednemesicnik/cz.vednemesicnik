import { keptLength, keptText } from '@vednemesicnik/ui/public/kept-text.ts'

/** The most characters of why an act was done. */
export const REASON_MAX_LENGTH = 1000

export type ReasonProblem = 'missing' | 'too-long'

/** A reason as the history keeps it, or what is wrong with it. */
export function checkReason(
  written: string,
): { ok: true; reason: string } | { ok: false; problem: ReasonProblem } {
  if (keptLength(written) > REASON_MAX_LENGTH) return { ok: false, problem: 'too-long' }
  let reason = keptText(written)
  return reason === '' ? { ok: false, problem: 'missing' } : { ok: true, reason }
}
