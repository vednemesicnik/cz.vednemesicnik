import { readAmount, readDay, readQuantity } from './cell-values.ts'
import { parseCsv } from './csv.ts'
import type { Finding, SheetName } from './finding.ts'

/** The columns the import reads. Their order is the spreadsheet's business, and so are the others. */
export const SHEET_COLUMNS = {
  Faktury: [
    'Číslo faktury',
    'Datum vystavení',
    'Datum splatnosti',
    'Odběratel',
    'IČO',
    'DIČ',
    'Ulice a číslo',
    'Obec',
    'PSČ',
    'E-mail',
    'Celkem',
    'Variabilní symbol',
    'Stav',
    'Datum úhrady',
    'ID souboru',
    'Odkaz na PDF',
    'Poznámka',
    'Vystavil',
    'Naposledy upraveno',
  ],
  Nastavení: ['Klíč', 'Hodnota'],
  Odběratelé: ['Název', 'IČO', 'DIČ', 'Ulice a číslo', 'Obec', 'PSČ', 'E-mail'],
  Položky: [
    'Číslo faktury',
    'Pořadí',
    'Popis',
    'Množství',
    'Jednotka',
    'Cena za jednotku',
    'Celkem',
  ],
} as const satisfies Record<SheetName, readonly string[]>

/** A row's number in the spreadsheet, its heading being row 1, and its cells by their columns. */
export type SheetRow = { cells: Readonly<Record<string, string>>; row: number }

/** The rows of a list with something in them, and why it could not be read. */
export type SheetTable = { problems: Finding[]; rows: SheetRow[] }

/** Reads one list from the text of its CSV file. */
export function readSheetTable(sheet: SheetName, text: string): SheetTable {
  let table = parseCsv(text)
  if (table === null) return { problems: [{ message: 'the file is not CSV.', sheet }], rows: [] }

  let headings = (table[0] ?? []).map(cellText)
  let problems = SHEET_COLUMNS[sheet].flatMap((column): Finding[] => {
    let count = headings.filter((heading) => heading === column).length
    if (count === 1) return []
    return [
      { column, message: count === 0 ? 'the column is missing.' : 'it is there twice.', sheet },
    ]
  })
  if (problems.length > 0) return { problems, rows: [] }

  let rows = table.slice(1).map((cells, index) => ({
    cells: Object.fromEntries(
      SHEET_COLUMNS[sheet].map((column) => [
        column,
        cellText(cells[headings.indexOf(column)] ?? ''),
      ]),
    ),
    row: index + 2,
  }))
  return { problems: [], rows: rows.filter(({ cells }) => hasContent(cells)) }
}

/** A row prepared in advance may carry a state chosen for it and nothing else. */
function hasContent(cells: SheetRow['cells']): boolean {
  return Object.entries(cells).some(([column, text]) => column !== 'Stav' && text !== '')
}

function cellText(text: string): string {
  return text.normalize('NFC').trim()
}

/** The cells of one row as values. What cannot be read comes back `null` and is a problem. */
export type RowReader = {
  amount(column: string): number | null
  day(column: string): Temporal.PlainDate | null
  quantity(column: string): number | null
  refuse(column: string, message: string): void
  text(column: string): string
}

export function createRowReader(
  sheet: SheetName,
  { cells, row }: SheetRow,
  problems: Finding[],
): RowReader {
  let text = (column: string) => cells[column] ?? ''
  let refuse = (column: string, message: string) => {
    problems.push({ column, message, row, sheet })
  }
  let read = <Value>(column: string, from: (text: string) => Value | null, message: string) => {
    let value = from(text(column))
    if (value === null) refuse(column, text(column) === '' ? 'it is empty.' : message)
    return value
  }

  return {
    amount: (column) => read(column, readAmount, 'it is not an amount such as 1 234,50.'),
    day: (column) => read(column, readDay, 'it is not a day such as 5. 8. 2026 or 2026-08-05.'),
    quantity: (column) => read(column, readQuantity, 'it is not a number such as 2 or 1,5.'),
    refuse,
    text,
  }
}
