import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Board } from '../data/boards.server.ts'
import type { ColumnState } from '../domain/board-columns.ts'
import {
  inCardOrder,
  isMine,
  type SolverFilter,
  type SolverPerson,
} from '../domain/solver-filter.ts'

/* The sentences of a board (`11a`–`11h`), as the drawings have them. The strip of a closed one is
   its tasks' too (`tasks/task-words.ts`). */

/** What the tabs over a board and its archive are of, for a screen reader. */
export function boardTabsLabel(boardName: string): string {
  return tied`Nástěnka ${boardName}`
}

/** Where the board's archive is offered under the words of `emptyBoard` (`11h`). */
export const TO_ARCHIVE = tied`Přejít do archivu`

/** What stands in place of the columns when no task is on them. */
export type EmptyBoard = { text: string | null; title: string }

/** Only for who may add a task (`11d`). */
const FIRST_TASK = tied`Zapište, co je potřeba udělat. Úkol může počkat v zásobníku, nebo jít rovnou do sloupce K řešení, když je potřeba hned.`

/** Where the tasks went, whoever looks and also on a closed board (`11h`). */
const GONE = tied`Zrušené úkoly se tu nezobrazují, hotové jen prvních 30 dní.`

/**
 * Why a board shows no task: none was added yet, none ever was on a closed one, or those it had are
 * over.
 */
export function emptyBoard(
  { closedAt, hadTask }: Pick<Board, 'closedAt' | 'hadTask'>,
  canAdd: boolean,
): EmptyBoard {
  if (hadTask) return { text: GONE, title: tied`Na nástěnce už nic není` }
  if (closedAt !== null) return { text: null, title: tied`Na nástěnce žádný úkol nebyl` }
  return { text: canAdd ? FIRST_TASK : null, title: tied`Na nástěnce zatím nic není` }
}

const EMPTY_COLUMN = 'Žádný úkol.'

/** Why a column shows no task: none is in it, or the filter by solver leaves none (`11c`). */
export function emptyColumn(state: ColumnState, filter: SolverFilter, viewerId: string): string {
  if (filter === 'all') return EMPTY_COLUMN
  if (filter === 'none') {
    let hasSolvers = state === 'started' || state === 'done'
    return hasSolvers ? tied`Rozpracované a hotové úkoly řešitele mají.` : EMPTY_COLUMN
  }
  if (state === 'backlog') return tied`Úkoly v zásobníku nemají řešitele.`
  if (isMine(filter, viewerId)) return tied`Žádný váš úkol.`
  return filter.ids.length === 1
    ? tied`Žádný úkol vybraného řešitele.`
    : tied`Žádný úkol vybraných řešitelů.`
}

/** `11e`: what an administrator may do on a board whose group they are not in. */
export function notInBoardGroupNote(groupEmail: string): string {
  return tied`Nejste ve skupině ${groupEmail}. Úkoly můžete jen číst a mazat. Úkol smažete v jeho detailu.`
}

/** `12a`: under the heading of a column being ordered. */
export const ORDER_LEAD = tied`Nahoře je nejdůležitější úkol.`

/** After `ORDER_LEAD`, for who can drag a card on the board as well. */
export const ORDER_BY_MOUSE = tied`Myší jde karta přetáhnout i přímo na nástěnce.`

/** Ends the ordering; the other apps say _Hotovo_, which is a column and a button here. */
export const ORDER_OVER_LABEL = tied`Ukončit řazení`

/** `peopleText()` of the solvers in the order of the card, the viewer as _Vy_; at least one. */
export function solversText(
  solvers: readonly SolverPerson[],
  filter: SolverFilter,
  viewerId: string,
): string {
  let ordered = inCardOrder(solvers, filter, viewerId)
  return peopleText(ordered.map(({ id, name }) => (id === viewerId ? 'Vy' : name)))
}

/**
 * Who has a task, in the few words a card has room for: `Vy`, `Vy a Eliška Procházková`,
 * `Jana Nováková a 2 další`.
 *
 * @param names Everybody in the order they stand on the card; at least one.
 */
export function peopleText(names: readonly string[]): string {
  let [first = '', second] = names
  if (second === undefined) return first
  let others = names.length - 1
  if (others === 1) return tied`${first} a ${second}`
  return tied`${first} a ${others} ${others < 5 ? 'další' : 'dalších'}`
}
