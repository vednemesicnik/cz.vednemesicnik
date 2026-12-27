import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ColumnState } from '../../../domain/board-columns.ts'

/**
 * Why a column does not take the card over it, by what it does take (`12d`). _K řešení_ takes a
 * card from every other column.
 */
export const REFUSALS: Record<Exclude<ColumnState, 'ready'>, string> = {
  backlog: tied`Sem jde jen úkol ze sloupce K řešení.`,
  done: tied`Sem jde jen rozpracovaný úkol, který řešíte.`,
  started: tied`Sem jde jen úkol ze sloupce K řešení, který řešíte.`,
}
