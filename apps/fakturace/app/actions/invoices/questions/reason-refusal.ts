import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ReasonProblem } from '../../../domain/act-reason.ts'

/** Why the reason of an act was refused. `missing` is the act's own sentence. */
export function reasonRefusal(
  problem: ReasonProblem,
  missing: string,
): { field: string; message: string } {
  return {
    field: 'reason',
    message: problem === 'missing' ? missing : tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`,
  }
}
