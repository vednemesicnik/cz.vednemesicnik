/**
 * The _Podklady_ sheet in an issue's print folder, which the graphic designer reads: what stands in
 * the folder, who made each picture and what a text still waits for. The app writes it whole on every
 * run and never reads it. Its name, headers and notes are word for word those of the sheets
 * `SCRIPT__Publication__Designer_Handoff` keeps for the issues made before the app, except the note on an older
 * version, which the script does not tell apart. Cells leave the
 * app as they are, without `tied`.
 */

import { documentUrl } from './article.ts'
import { driveFileUrl } from './artwork.ts'
import { laterOf } from './time.ts'

export const PRINT_SHEET_NAME = 'Podklady'

export const PRINT_SHEET_HEADERS = [
  'Článek',
  'Text',
  'Obrázek',
  'Autor obrázku',
  'Zdroj',
  'Poznámka',
  'Aktualizováno',
] as const

/** An article whose text changed after its approval and has no copy yet. */
export const TEXT_CHANGED_NOTE =
  'Text upraven po schválení – čeká na nové schválení. Text zatím není v podkladech.'
/** The same with the last approved version in the folder. */
export const TEXT_CHANGED_KEPT_NOTE =
  'Text upraven po schválení – čeká na nové schválení. V podkladech je poslední schválená verze.'
/** The same with an approved version in the folder that is older than the last approved one. */
export const TEXT_CHANGED_OLDER_NOTE =
  'Text upraven po schválení – čeká na nové schválení. V podkladech je starší schválená verze, ne ta poslední.'

/** What an article's or an artwork group's folder holds, as its rows say it. */
export type PrintedHolder = {
  artworks: readonly {
    author: string
    /** When the copy reached the folder, `null` when the run did not look. */
    changedAt: Temporal.Instant | null
    fileId: string
    name: string
    source: string
  }[]
  name: string
  note: string
  text: { changedAt: Temporal.Instant | null; fileId: string } | null
}

export type PrintLink = { label: string; url: string }

export type PrintRow = {
  article: string
  author: string
  image: PrintLink | null
  note: string
  source: string
  text: PrintLink | null
  updatedAt: Temporal.Instant | null
}

/** Which text the folder holds: none, the last approved version or one approved before it. */
export type HeldText = 'last' | 'none' | 'older'

const CHANGED_NOTES = {
  last: TEXT_CHANGED_KEPT_NOTE,
  none: TEXT_CHANGED_NOTE,
  older: TEXT_CHANGED_OLDER_NOTE,
} as const satisfies Record<HeldText, string>

/**
 * The note on an article's rows. An article without an approved text gets none unless one is
 * awaited: it may never have a text of its own.
 */
export function textNote({ held, isChanged }: { held: HeldText; isChanged: boolean }): string {
  return isChanged ? CHANGED_NOTES[held] : ''
}

/** One row per artwork, or one for an article or a group without any. */
export function printRows(holders: readonly PrintedHolder[]): PrintRow[] {
  return holders.flatMap(({ artworks, name, note, text }): PrintRow[] => {
    let textUpdatedAt = text?.changedAt ?? null
    let row = {
      article: name,
      note,
      text: text === null ? null : { label: name, url: documentUrl(text.fileId) },
    }
    if (artworks.length === 0) {
      return [{ ...row, author: '', image: null, source: '', updatedAt: textUpdatedAt }]
    }
    return artworks.map((artwork) => ({
      ...row,
      author: artwork.author,
      image: { label: artwork.name, url: driveFileUrl(artwork.fileId) },
      source: artwork.source,
      updatedAt: laterOf(textUpdatedAt, artwork.changedAt),
    }))
  })
}
