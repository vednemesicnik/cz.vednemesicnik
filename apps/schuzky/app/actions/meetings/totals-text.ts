import type { SlotTotals } from '../../domain/votes.ts'

/** `4 Můžu · 1 Když to bude nutné · 0 Nemůžu`: it breaks between the choices only. */
export function totalsText({ maybe, no, yes }: SlotTotals): string {
  return [`${yes} Můžu`, `${maybe} Když to bude nutné`, `${no} Nemůžu`]
    .map((part) => part.replaceAll(' ', '\u00a0'))
    .join('\u00a0· ')
}
