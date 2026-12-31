import { keptLength, keptText } from '@vednemesicnik/ui/public/kept-text.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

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

/** A cancellation without its reason. */
export const CANCEL_REASON_MISSING = 'Uveďte důvod storna.'

/** A return for correction that does not say what is wrong. */
export const RETURN_REASON_MISSING = tied`Popište, co je na faktuře špatně.`
