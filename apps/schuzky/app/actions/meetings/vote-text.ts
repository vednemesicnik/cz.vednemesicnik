import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { untilDay } from '../../domain/time.ts'

/** The toast after the first vote is sent (`13d`). */
export function votedMessage(deadline: Temporal.PlainDate): string {
  return tied`Hlas je odeslaný. Změnit ho můžete do ${untilDay(deadline)}.`
}

/** The toast after a sent vote is changed, as _Uložit změnu_ said (copy `jsp4qdwn`). */
export function changedMessage(deadline: Temporal.PlainDate): string {
  return tied`Změna je uložená. Hlas můžete změnit do ${untilDay(deadline)}.`
}
