import {
  PRINT_SHEET_HEADERS,
  PRINT_SHEET_NAME,
  type PrintLink,
  type PrintRow,
} from '../domain/print-sheet.ts'
import { DATE_TIME_PATTERN, HEADER_STYLE, serialDate } from '../domain/record.ts'
import { createDriveCall, SHEETS_ENDPOINT } from './http.server.ts'
import { rgb } from './sheets.server.ts'
import { type Json, list, number, record, text } from './strict-json.ts'

/**
 * Writes the _Podklady_ sheet (`app/domain/print-sheet.ts`), looks included, in one batch the Sheets
 * API applies whole or not at all, so the designer never finds it half empty.
 *
 * Every text goes in as a `stringValue`, which Sheets keeps as it is: the names, credits and notes
 * come from public pages, and one starting with `=` must not run as a formula. A link is a property
 * of its cell for the same reason, never a `HYPERLINK`.
 *
 * A failure throws with Google's status alone, because its message can quote a cell.
 */
export type PrintSheets = {
  write(spreadsheetId: string, rows: readonly PrintRow[]): Promise<void>
}

export type PrintSheetsOptions = {
  accessToken: string
  fetch?: typeof globalThis.fetch
}

const TIME_ZONE = 'Europe/Prague'

function textCell(value: string): Json {
  return value === '' ? {} : { userEnteredValue: { stringValue: value } }
}

function linkCell(link: PrintLink | null): Json {
  if (link === null) return {}
  return {
    ...textCell(link.label),
    userEnteredFormat: { textFormat: { link: { uri: link.url } } },
  }
}

function timeCell(at: Temporal.Instant | null): Json {
  if (at === null) return {}
  return {
    userEnteredFormat: { numberFormat: { pattern: DATE_TIME_PATTERN, type: 'DATE_TIME' } },
    userEnteredValue: { numberValue: serialDate(at) },
  }
}

function headerCell(value: string): Json {
  return {
    ...textCell(value),
    userEnteredFormat: {
      backgroundColor: rgb(HEADER_STYLE.background),
      textFormat: { bold: true, foregroundColor: rgb(HEADER_STYLE.color) },
    },
  }
}

function rowCells(row: PrintRow): Json[] {
  return [
    textCell(row.article),
    linkCell(row.text),
    linkCell(row.image),
    textCell(row.author),
    textCell(row.source),
    textCell(row.note),
    timeCell(row.updatedAt),
  ]
}

/** The list to write into: _Podklady_ wherever a person moved it, or else the first one. */
type Target = { columnCount: number; rowCount: number; sheetId: number; title: string }

function targetOf(spreadsheet: Json): Target {
  let lists = list(spreadsheet['sheets']).map((sheet) => {
    let properties = record(sheet['properties'])
    let grid = record(properties['gridProperties'] ?? {})
    return {
      columnCount: number(grid['columnCount']),
      rowCount: number(grid['rowCount']),
      sheetId: number(properties['sheetId']),
      title: text(properties['title']),
    }
  })
  let target = lists.find((each) => each.title === PRINT_SHEET_NAME) ?? lists[0]
  if (target === undefined) throw new TypeError('expected a list')
  return target
}

function requestsFor(target: Target, rows: readonly PrintRow[]): Json[] {
  let { sheetId } = target
  let columnCount = PRINT_SHEET_HEADERS.length
  return [
    {
      updateSpreadsheetProperties: { fields: 'timeZone', properties: { timeZone: TIME_ZONE } },
    },
    {
      updateSheetProperties: {
        fields: 'title,gridProperties(rowCount,columnCount,frozenRowCount)',
        properties: {
          /* Never smaller than it is; a cell written outside the grid is refused. */
          gridProperties: {
            columnCount: Math.max(target.columnCount, columnCount),
            frozenRowCount: 1,
            rowCount: Math.max(target.rowCount, rows.length + 1),
          },
          sheetId,
          title: PRINT_SHEET_NAME,
        },
      },
    },
    {
      /* Over the whole list, so whatever the rows do not cover is cleared. */
      updateCells: {
        fields: 'userEnteredValue,userEnteredFormat,textFormatRuns',
        range: { sheetId },
        rows: [
          { values: PRINT_SHEET_HEADERS.map(headerCell) },
          ...rows.map((row) => ({ values: rowCells(row) })),
        ],
      },
    },
    {
      autoResizeDimensions: {
        dimensions: { dimension: 'COLUMNS', endIndex: columnCount, sheetId, startIndex: 0 },
      },
    },
  ]
}

export function createPrintSheets(options: PrintSheetsOptions): PrintSheets {
  let call = createDriveCall(options.accessToken, options.fetch ?? globalThis.fetch)

  async function answered(what: string, url: URL, init?: RequestInit): Promise<Response> {
    let response = await call(what, url, init)
    if (response === null) throw new Error(`${what}: no answer`)
    if (!response.ok) throw new Error(`${what}: HTTP ${response.status}`)
    return response
  }

  return {
    async write(spreadsheetId, rows) {
      let base = `${SHEETS_ENDPOINT}/${encodeURIComponent(spreadsheetId)}`
      let url = new URL(base)
      url.searchParams.set(
        'fields',
        'sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))',
      )
      let what = 'the Podklady sheet was not looked at'
      let response = await answered(what, url)
      let target: Target
      try {
        target = targetOf(record(await response.json()))
      } catch {
        throw new Error(`${what}: the answer was cut short or not in the expected shape`)
      }
      await answered('the Podklady sheet was not written', new URL(`${base}:batchUpdate`), {
        body: JSON.stringify({ requests: requestsFor(target, rows) }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })
    },
  }
}
