/**
 * The two CSV files the import takes from the newsroom's sheet (`16j`): what is wrong with a chosen
 * one, checked the same in the browser after choosing and on the server, and the page's words about
 * it.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { parseCsv } from './csv.ts'

export type SheetKind = 'contacts' | 'roles'

/** The lists of the sheet, as the sheet names them. */
const SHEET_NAMES: Record<SheetKind, string> = { contacts: 'Kontakty', roles: 'Role' }

/** The columns the import reads; the sheet has more, and those stay behind. */
const COLUMNS = {
  contacts: ['Jméno', 'Role', 'E-mail', 'Stav'],
  roles: ['Role', 'Označení na webu', 'Pořadí'],
} as const

export const MAX_SHEET_SIZE = 1024 * 1024

/** The row's number in the sheet, its heading being row 1, and its cells by their columns. */
export type SheetRow = { cells: Record<string, string>; row: number }

export type SheetCheck = { message: string; ok: false } | { ok: true; rows: SheetRow[] }

export function sheetLabel(kind: SheetKind): string {
  return `List ${SHEET_NAMES[kind]}`
}

export function missingSheetMessage(kind: SheetKind): string {
  return tied`Vyberte soubor s listem ${SHEET_NAMES[kind]}.`
}

export const UNREADABLE_SHEET_MESSAGE =
  'Stáhněte list znovu. Soubor se nepodařilo přečíst jako CSV.'

/** A file whose name does not end in `.csv`. The name may have no extension at all. */
function wrongExtensionMessage(name: string): string {
  let extension = /\.([^.\s]+)$/.exec(name)?.[1]
  return extension === undefined
    ? 'Vyberte soubor CSV. Tento soubor nemá příponu.'
    : tied`Vyberte soubor CSV. Tento má příponu ${extension}.`
}

function missingColumnsMessage(kind: SheetKind, columns: readonly string[]): string {
  let names =
    columns.length === 1
      ? tied`chybí sloupec ${columns[0]}`
      : tied`chybí sloupce ${columns.slice(0, -1).join(', ')} a ${columns.at(-1)}`
  return tied`Vyberte soubor s listem ${SHEET_NAMES[kind]}. V tomto souboru ${names}.`
}

const EMPTY_SHEET_MESSAGES: Record<SheetKind, string> = {
  contacts: tied`Vyberte soubor s listem Kontakty, ve kterém je aspoň jeden člověk.`,
  roles: tied`Vyberte soubor s listem Role, ve kterém je aspoň jedna role.`,
}

/** What the file's name and size alone rule out, before it is read; `null` when nothing. */
export function checkSheetFile(
  kind: SheetKind,
  file: { name: string; size: number },
): string | null {
  if (!file.name.toLowerCase().endsWith('.csv')) return wrongExtensionMessage(file.name)
  if (file.size > MAX_SHEET_SIZE) {
    return tied`Vyberte soubor s listem ${SHEET_NAMES[kind]} o velikosti nejvýš 1 MB.`
  }
  return null
}

/** The rows of the file, those with nothing in the columns the import reads left out. */
export function readSheet(kind: SheetKind, bytes: Uint8Array): SheetCheck {
  let text = decoded(bytes)
  let table = text === null ? null : parseCsv(text)
  if (table === null) return { message: UNREADABLE_SHEET_MESSAGE, ok: false }

  let headings = (table[0] ?? []).map(cellText)
  let missing = COLUMNS[kind].filter((column) => !headings.includes(column))
  if (missing.length > 0) return { message: missingColumnsMessage(kind, missing), ok: false }

  let rows = table.slice(1).map((cells, index) => ({
    cells: Object.fromEntries(
      COLUMNS[kind].map((column) => [column, cellText(cells[headings.indexOf(column)] ?? '')]),
    ),
    row: index + 2,
  }))
  let filled = rows.filter((row) => isFilled(kind, row))
  if (filled.length === 0) return { message: EMPTY_SHEET_MESSAGES[kind], ok: false }
  return { ok: true, rows: filled }
}

/**
 * Whether the row is about anybody. The sheet's reserve rows can carry a state chosen in advance,
 * so a contact with nothing but a state is one of them.
 */
function isFilled(kind: SheetKind, { cells }: SheetRow): boolean {
  if (kind === 'roles') return cells.Role !== ''
  return cells['Jméno'] !== '' || cells.Role !== '' || cells['E-mail'] !== ''
}

function cellText(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim()
}

/** The file as text, `null` when it is not UTF-8, as a renamed `.xlsx` is not. */
function decoded(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}
