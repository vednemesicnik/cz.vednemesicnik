import type { StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Task } from '../../data/tasks.server.ts'
import type { TaskState } from '../../domain/task-state.ts'
import {
  calendarDate,
  clockTime,
  longDate,
  pragueDay,
  shortDate,
  shortSinceText,
  sinceText,
} from '../../domain/time.ts'

/* The sentences of a task's page (`13a`–`13f`) and of its form (`15a`, `15b`), as the drawings
   have them. */

/** The toast over a task just added (`13b`). */
export function addedMessage(number: number, isReady: boolean): string {
  return isReady
    ? tied`Úkol #${number} byl přidán do sloupce K řešení.`
    : tied`Úkol #${number} byl přidán do zásobníku.`
}

/** The toast over a task just edited (`13b`). */
export function savedMessage(number: number): string {
  return tied`Změny úkolu #${number} se uložily.`
}

/** Over the button that adds a task: who will read it, and what does not belong in it. */
export function visibilityNotice(groupEmail: string): string {
  return tied`Úkol uvidí všichni ve skupině ${groupEmail} i správci aplikace. Nepište sem osobní údaje lidí mimo spolek, třeba telefonní čísla nebo adresy.`
}

/** What a change of a task that did not go through came to. */
export const NOT_ADDED = 'Úkol se neuložil.'
export const NOT_EDITED = 'Změny se neuložily.'

/** `15c`: under what somebody else changed first, over the form with the task as it is now. */
export const NOT_EDITED_FORM = tied`Vaše změny se neuložily. Ve formuláři je aktuální znění.`

/** `13g`: the same on the task's own page. */
export const NOT_CHANGED = tied`Změna se neuložila. Na stránce vidíte aktuální stav.`

/** The board was closed while the form was being written (`15b`), and what came of the form. */
export function closedMeanwhile(
  closedAt: Temporal.Instant,
  at: Temporal.Instant,
  outcome: string,
): string {
  let since = pragueDay(closedAt).equals(pragueDay(at))
    ? `dnešních ${clockTime(closedAt)}`
    : calendarDate(closedAt)
  return tied`Nástěnka je od ${since} zavřená. ${outcome}`
}

/** `13e`, `11e`: why a page of a closed board offers nothing to do. */
export function closedBoardNote(closedAt: Temporal.Instant): string {
  return tied`Nástěnka je zavřená od ${calendarDate(closedAt)}. Úkoly na ní jde jen číst.`
}

/** `13e`: what an administrator may do on a board whose group they are not in. */
export function notInGroupNote(groupEmail: string): string {
  return tied`Nejste ve skupině ${groupEmail}. Úkol můžete číst a smazat. Upravovat ho nemůžete.`
}

/** The colour of each state's tag; a cancelled task's is that of anything put away. */
export const STATE_TONES: Record<TaskState, StatusTone> = {
  backlog: 'neutral',
  cancelled: 'neutral',
  done: 'done',
  ready: 'waiting',
  started: 'running',
}

/**
 * What stands beside a state's tag: since when the task has been in it, or for one that is over
 * the day it ended (`13a`, `13c`), in full and for a phone (`13f`).
 */
export function stateDetail(
  { state, stateSince }: Pick<Task, 'state' | 'stateSince'>,
  at: Temporal.Instant,
): { full: string; short: string } {
  if (state === 'done' || state === 'cancelled') {
    let day = pragueDay(stateSince)
    return { full: longDate(day), short: shortDate(day, pragueDay(at)) }
  }
  return { full: sinceText(stateSince, at), short: shortSinceText(stateSince, at) }
}

/** `13d`: a cancelled task has no solvers; the history names those who lost it. */
export const NOBODY = 'Nikdo.'
export const NOBODY_ANY_MORE = tied`Nikdo. V historii najdete, kdo úkol před zrušením řešil.`
