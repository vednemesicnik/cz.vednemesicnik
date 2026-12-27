import { keptLength, keptText } from '@vednemesicnik/ui/public/kept-text.ts'

/** The most characters of what came of a task and of why it was cancelled (`product.md` § States). */
export const OUTCOME_MAX_LENGTH = 1000

export type OutcomeCheck = { ok: true; text: string | null } | { ok: false }

/** A result or a reason as the task keeps it, none for an empty one, or that it is too long. */
export function checkOutcome(written: string): OutcomeCheck {
  if (keptLength(written) > OUTCOME_MAX_LENGTH) return { ok: false }
  let text = keptText(written)
  return { ok: true, text: text === '' ? null : text }
}
