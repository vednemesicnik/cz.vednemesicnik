import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import type { OverviewTable } from '../../domain/votes.ts'

/* The words of the organiser's _Termíny_ (`40b`). */
export const DATES_TEXT = {
  pick: 'Vybrat',
  tieBroken: tied`Při shodě rozhoduje méně Nemůžu, pak více Když to bude nutné.`,
  title: 'Termíny',
  unsuited: tied`Komu se nehodí`,
  withAccount: `(s${NBSP}účtem)`,
  withoutAccount: `(bez${NBSP}účtu)`,
  withoutVote: tied`Bez hlasu`,
  /* Set apart from `withoutVote`: these people have voted, only not on this date (`14ag`). */
  withoutVoteHere: tied`Bez hlasu u tohoto termínu`,
}

/** Names written out where they belong; of more, the line that opens them stands instead (`40b`). */
export const MANY_NAMES = 5

/**
 * `Bez hlasu: 19 lidí`: the line the names open under. It stands only from `MANY_NAMES` people up,
 * where Czech counts them as _lidí_.
 */
export function peopleCount(label: string, count: number): string {
  return tied`${label}: ${count} lidí`
}

/** `hlasovalo 5 z 9`, beside the heading of the votes (`13a`, `40b`). */
export function votedText({ invited, voted }: Pick<OverviewTable, 'invited' | 'voted'>): string {
  return tied`hlasovalo ${voted} z ${invited}`
}
