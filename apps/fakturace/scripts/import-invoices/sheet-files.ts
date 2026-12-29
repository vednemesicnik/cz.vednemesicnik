import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { Finding, SheetName } from './finding.ts'
import { readSheetTable, SHEET_COLUMNS, type SheetTable } from './sheet-table.ts'

export type Sheets = Record<SheetName, SheetTable>

const SHEET_NAMES = Object.keys(SHEET_COLUMNS) as SheetName[]

/**
 * Reads the four lists from a folder with their CSV files. Google Sheets names a file after the
 * spreadsheet and the list, `Evidence - Faktury.csv`; `Faktury.csv` does as well.
 */
export async function readSheetFiles(directory: string): Promise<Sheets> {
  let files = await readdir(directory)
  let tables = await Promise.all(
    SHEET_NAMES.map(async (sheet) => [sheet, await readSheetFile(directory, files, sheet)]),
  )
  return Object.fromEntries(tables) as Sheets
}

async function readSheetFile(
  directory: string,
  files: readonly string[],
  sheet: SheetName,
): Promise<SheetTable> {
  /* macOS writes the accents of a name apart from their letters. */
  let own = files.filter((file) => {
    let name = file.normalize('NFC')
    return name === `${sheet}.csv` || name.endsWith(` - ${sheet}.csv`)
  })
  let [file] = own
  if (file === undefined) return refused(sheet, `the folder has no ${sheet}.csv.`)
  if (own.length > 1) return refused(sheet, 'the folder has more than one file of it.')

  let text = decoded(await readFile(join(directory, file)))
  return text === null ? refused(sheet, 'the file is not in UTF-8.') : readSheetTable(sheet, text)
}

function refused(sheet: SheetName, message: string): SheetTable {
  let problem: Finding = { message, sheet }
  return { problems: [problem], rows: [] }
}

function decoded(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}
