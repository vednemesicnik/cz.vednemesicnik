import {
  GROUP_CHANGE_SHOWS,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Board, BoardClash } from '../../data/boards.server.ts'
import { deletionDate } from '../../domain/closed-board.ts'
import type { BoardStanding } from '../../domain/membership.ts'
import { KEY_MAX_LENGTH } from '../../domain/public/board-key.ts'
import { NAME_MAX_LENGTH } from '../../domain/public/board-name.ts'
import { calendarDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { taskWord } from '../task-word.ts'

/* The sentences of Settings (`20a`–`20d`), as the copywriter settled them. The ones every app
   says alike are the kit's (`sign-in/access-address.ts`). */

export const NAME_MISSING = 'Zadejte název nástěnky.'
export const NAME_TOO_LONG = `Zkraťte název na nejvýš ${NAME_MAX_LENGTH} znaků.`

export const KEY_MISSING = 'Zadejte klíč do adresy.'
export const KEY_BAD_CHARACTERS = tied`Použijte jen malá písmena bez diakritiky, číslice a pomlčku.`
export const KEY_TOO_LONG = `Zkraťte klíč na nejvýš ${KEY_MAX_LENGTH} znaků.`

/** The error of a value another board holds, by the name of that board. */
export const CLASH_MESSAGES: Record<BoardClash, (holder: string) => string> = {
  'duplicate-group': (holder) => `Zadejte jinou skupinu. Tato skupina už má nástěnku ${holder}.`,
  'duplicate-key': (holder) => `Zvolte jiný klíč. Tento už má nástěnka ${holder}.`,
  'duplicate-name': (holder) => `Zvolte jiný název. Nástěnka ${holder} už existuje.`,
}

export const BOARDS_LEAD = tied`Každou nástěnku vidí členové její skupiny Google a všichni správci aplikace. Správci mohou mazat úkoly na otevřených nástěnkách.`

export const ADMINISTRATORS_LEAD = tied`Správci mění Nastavení a čtou každou nástěnku. Mohou mazat úkoly na otevřených nástěnkách. Přidávat a brát si úkoly mohou jen na nástěnkách svých skupin.`

/** The hint under the group's field of a new board. */
export const NEW_GROUP_HINT = tied`Nástěnku uvidí členové této skupiny a správci aplikace.`

/** The hint under the group's field of a board that has one: what a change does to people. */
export const CHANGED_GROUP_HINT = tied`Po změně uvidí nástěnku členové nové skupiny a správci aplikace. ${GROUP_CHANGE_SHOWS}`

export const LOCKED_KEY_HINT = tied`Nejde změnit: je v odkazech na úkoly.`

export const CLOSING_TEXT = tied`Úkoly půjde jen číst. Nové už nepřidáte. Nástěnku nepůjde znovu otevřít. Za 3 roky se smaže i s úkoly.`

/** What a removed administrator may still do, after the sentence every app says. */
export const REMOVED_ADMINISTRATOR_KEEPS = tied`Přihlásit se může dál a uvidí jen nástěnky svých skupin.`

/**
 * The line of a board's row (`20a`): its path and its tasks; for one without any, who added it and
 * when, and for a closed one, when it closed and when it goes. An open board of a group the
 * administrator is not in says what they may do on it.
 */
export function boardLine(
  board: Board,
  standing: BoardStanding | undefined,
  taskCount: number,
): string {
  let tasks = taskCount === 0 ? 'bez úkolů' : `${taskCount} ${taskWord(taskCount)}`
  let parts = [routes.board.href({ key: board.key }), tasks]
  if (board.closedAt !== null) {
    parts.push(
      `Zavřeno ${calendarDate(board.closedAt)}`,
      `smaže se ${deletionDate(board.closedAt)}`,
    )
    return parts.join(' · ')
  }
  if (taskCount === 0) {
    parts.push(`Přidáno ${calendarDate(board.addedAt)}`, `od účtu ${board.addedBy}`)
  }
  if (standing === 'not-member') parts.push(tied`nejste ve skupině, úkoly můžete číst a mazat`)
  return parts.join(' · ')
}

/** `20d`: the note under a board whose group the membership service no longer knows. */
export function unknownGroupNote(groupEmail: string): string {
  return tied`${unknownGroupMessage(groupEmail)} Bez ověření členství se nástěnka na přehledu nezobrazí.`
}

export function addedMessage(name: string): string {
  return `Přidána nástěnka ${name}.`
}

export function savedMessage(name: string): string {
  return `Nástěnka ${name} je uložená.`
}

export function closedMessage(name: string): string {
  return `Nástěnka ${name} je zavřená.`
}
