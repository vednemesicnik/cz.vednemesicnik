import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ArchivedTask, ArchivePart } from '../data/archived-tasks.server.ts'
import type { Board } from '../data/boards.server.ts'
import { beginningOf } from '../domain/archive.ts'
import { taskWord } from './task-word.ts'

/* The sentences of a board's archive (`17a`–`17d`), as the drawings have them. */

/** The page's name in the browser. */
export function archiveTitle(boardName: string): string {
  return tied`Archiv nástěnky ${boardName}`
}

export const SEARCH_LABEL = tied`Hledat v názvech úkolů`
export const SEARCH_PLACEHOLDER = tied`Hledat v názvech`

/** What a search found, for a screen reader; on the screen the list says it. */
export function foundText(found: number): string {
  return found === 0 ? tied`Žádný úkol` : tied`${found} ${taskWord(found)}`
}

/** Who had the task, with the word for what they did with it, and its number. */
export function archivedTaskFacts({
  number,
  solvers,
  state,
}: Pick<ArchivedTask, 'number' | 'solvers' | 'state'>): string {
  /* The dot stays with the number, so a wrapped line does not end with it. */
  return tied`${solversText(solvers, state)} ·${NBSP}#${number}`
}

function solversText(solvers: readonly string[], state: ArchivedTask['state']): string {
  if (solvers.length === 0) return tied`bez řešitele`
  let word = solvers.length === 1 ? 'řešitel' : 'řešitelé'
  let names = solvers.join(', ')
  return state === 'cancelled' ? tied`dosavadní ${word}: ${names}` : tied`${word}: ${names}`
}

/** How the task turned out, as the row has room for it, or `null` when nobody wrote it. */
export function archivedTaskNote({ text }: Pick<ArchivedTask, 'text'>): string | null {
  return text === null ? null : tied`${beginningOf(text)}`
}

export const WHOLE_ARCHIVE = tied`Zobrazit celý archiv`

/** What stands in place of the list when there is nothing to show. */
export type EmptyArchive = { text: string | null; title: string }

/** `17b`: a search that found nothing, and where else the task may be. */
export function emptySearch(
  query: string,
  { hasDoneOnBoard }: Pick<ArchivePart, 'hasDoneOnBoard'>,
): EmptyArchive {
  return {
    text: hasDoneOnBoard
      ? tied`Prvních 30 dní po dokončení najdete úkoly na nástěnce ve sloupci Hotovo.`
      : null,
    title: tied`Pro „${query}“ se nic nenašlo`,
  }
}

/** `17d`: an archive that holds nothing, and what comes to it, if anything can. */
export function emptyArchive(
  { closedAt }: Pick<Board, 'closedAt'>,
  { hasDoneOnBoard }: Pick<ArchivePart, 'hasDoneOnBoard'>,
): EmptyArchive {
  let title = tied`Archiv je prázdný`
  if (closedAt === null) {
    return {
      text: tied`Zrušené úkoly sem přijdou hned, hotové 30 dní po dokončení. Úkoly se smažou tři roky po zrušení nebo dokončení.`,
      title,
    }
  }
  return {
    text: hasDoneOnBoard ? tied`Hotové úkoly sem přijdou 30 dní po dokončení.` : null,
    title,
  }
}
