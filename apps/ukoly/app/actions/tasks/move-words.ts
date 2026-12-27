import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MoveRequest, MoveResult } from '../../data/task-moves.server.ts'
import type { Task } from '../../data/tasks.server.ts'

/* The words of a task's moves: their toasts (`13b`) and their dialogs (`14a`, `14b`, `14e`). */

type Made = Extract<MoveResult, { ok: true }>

/** A move of the task as a whole, or of the person themself. */
export type PlainMoveRequest = Exclude<MoveRequest, { move: 'remove-solvers' }>

/**
 * The toast over the page a move leads to (`13b`): what became of the task.
 *
 * @param named The task as that page tells it from others: `#11`, or `Spolek #11` where it lists the
 *   tasks of more boards, whose numbers repeat.
 */
export function movedMessage(move: PlainMoveRequest['move'], named: string, made: Made): string {
  let task = `Úkol ${named}`
  switch (move) {
    case 'backlog':
      return tied`${task} je zpět na začátku zásobníku.`
    case 'cancel':
      return tied`${task} je zrušený.`
    case 'finish':
      return tied`${task} je označený jako hotový.`
    case 'let-go':
      return made.isBack
        ? tied`${task} už neřešíte a je zpět ve sloupci K řešení.`
        : tied`${task} už neřešíte.`
    case 'ready':
      return tied`${task} je na konci sloupce K řešení.`
    case 'reopen':
      return tied`${task} je znovu otevřený.`
    case 'restore':
      return tied`${task} je na začátku zásobníku.`
    case 'start':
      return tied`${task} je rozpracovaný.`
    case 'stop':
      return made.solverCount > 1
        ? tied`${task} je zpět ve sloupci K řešení a všichni ho dál řešíte.`
        : tied`${task} je zpět ve sloupci K řešení a dál ho řešíte.`
    case 'take':
      return made.wasMade ? tied`Teď řešíte úkol ${named}.` : tied`${task} už řešíte.`
  }
}

/** What the result and the reason are for, under their fields. */
export const RESULT_HINT = tied`Co z úkolu vzešlo. Uvidí ho každý, kdo vidí nástěnku.`
export const REASON_HINT = tied`Důvod uvidí každý, kdo vidí nástěnku.`

export const RESULT_TOO_LONG = tied`Zkraťte výsledek na nejvýš 1\u00a0000 znaků.`
export const REASON_TOO_LONG = tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`

/** Name what was written with a move the task did not take (`13g`). */
export const UNSAVED_RESULT = 'Váš neuložený výsledek'
export const UNSAVED_REASON = 'Váš neuložený důvod'

/** `14b`: what cancelling does, which its solvers do not come back from. */
export function cancelText(hasSolvers: boolean): string {
  return hasSolvers
    ? tied`Úkol zmizí z nástěnky. Můžete ho obnovit, ale bude bez řešitelů.`
    : tied`Úkol zmizí z nástěnky. Můžete ho obnovit.`
}

/** `14e`: what going back to the backlog does. */
export const BACKLOG_TEXT = tied`V zásobníku bude úkol bez řešitelů. V historii zůstane, kdo ho řešil.`

/** Everybody who has the task, whoever looks first as _Vy_ (`14b`). */
export function solverNames({ solvers }: Pick<Task, 'solvers'>, personId: string): string {
  let others = solvers.filter(({ id }) => id !== personId).map(({ name }) => name)
  return [...(others.length < solvers.length ? ['Vy'] : []), ...others].join(', ')
}
