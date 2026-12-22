import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Decision } from '../data/requests.server.ts'
import { calendarMoment } from '../domain/time.ts'

/** When and by whom a request was decided, the value of _Vyřízeno_ (`20n`, `20o`, `22g`). */
export function decidedText({ at, by }: Pick<Decision, 'at' | 'by'>): string {
  return by === null ? calendarMoment(at) : tied`${calendarMoment(at)} · ${by}`
}
