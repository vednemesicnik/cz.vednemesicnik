import type { GoogleAnswer, GoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { recordIn, recordsIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import { SHEET_CELL_FIELDS, type SheetCell } from '@vednemesicnik/server-kit/google/sheet-cells.ts'

/**
 * The accountant's sheet, a tab for each year: written from the database and never read back, since
 * a sheet somebody can edit is one where a deleted row would change what an invoice says.
 */

const SHEETS_ENDPOINT = 'https://sheets.googleapis.com/v4/spreadsheets'

/** The mark of the last write on a tab: a cell could be sorted, edited or deleted by a reader. */
const FINGERPRINT_KEY = 'fakturace-export'

/** What the marks of the script that wrote the sheet before the app begin with. */
const SCRIPT_KEY_PREFIX = 'billing.'

/** Every year goes in one call, and nobody waits for it at a screen. */
const WRITE_TIME_LIMIT_MS = 60_000

/** A tab as it stands. */
export type YearTab = {
  columnCount: number
  /** Of the rows the last write put there; `null` for a tab the app has not written yet. */
  fingerprint: string | null
  id: number
  /** The marks a write replaces, by the IDs Google gave them. */
  markIds: readonly number[]
  rowCount: number
}

/** The tabs of the sheet: the years' own by their names, and the ID of every one of them. */
export type SheetTabs = { byName: ReadonlyMap<string, YearTab>; takenIds: ReadonlySet<number> }

/** A year as its tab should say it, the header first. */
export type YearRows = {
  fingerprint: string
  rows: readonly (readonly SheetCell[])[]
  year: number
}

export type AccountingSheet = {
  tabs(signal: AbortSignal): Promise<GoogleAnswer<SheetTabs>>
  /**
   * Writes each year whole over what its tab says, all of them or none. A person's own column widths
   * and filters stay.
   */
  write(years: readonly YearRows[], tabs: SheetTabs): Promise<GoogleAnswer<null>>
}

function numberIn(value: unknown): number {
  return typeof value === 'number' ? value : 0
}

function yearTab(sheet: Record<string, unknown>): YearTab {
  let properties = recordIn(sheet['properties'])
  let grid = recordIn(properties['gridProperties'])
  let marks = recordsIn(sheet['developerMetadata']).filter(({ metadataKey }) => {
    let key = String(metadataKey)
    return key === FINGERPRINT_KEY || key.startsWith(SCRIPT_KEY_PREFIX)
  })
  let own = marks.find(({ metadataKey }) => metadataKey === FINGERPRINT_KEY)
  return {
    columnCount: numberIn(grid['columnCount']),
    fingerprint: own === undefined ? null : String(own['metadataValue']),
    id: numberIn(properties['sheetId']),
    markIds: marks.map(({ metadataId }) => numberIn(metadataId)),
    rowCount: numberIn(grid['rowCount']),
  }
}

/** The requests that write one year, for a tab that is there or one they add under `newId`. */
function yearRequests({ fingerprint, rows, year }: YearRows, tab: YearTab | null, newId: number) {
  let sheetId = tab?.id ?? newId
  let gridProperties = {
    columnCount: Math.max(tab?.columnCount ?? 0, rows[0]?.length ?? 0),
    frozenRowCount: 1,
    /* Google refuses to freeze every row a tab has. */
    rowCount: Math.max(tab?.rowCount ?? 0, rows.length, 2),
  }
  let grid =
    tab === null
      ? { addSheet: { properties: { gridProperties, sheetId, title: String(year) } } }
      : {
          updateSheetProperties: {
            fields: 'gridProperties(columnCount,frozenRowCount,rowCount)',
            properties: { gridProperties, sheetId },
          },
        }
  return [
    grid,
    /* The range is the whole tab, so what the rows do not reach is cleared. */
    {
      updateCells: {
        fields: SHEET_CELL_FIELDS,
        range: { sheetId },
        rows: rows.map((values) => ({ values })),
      },
    },
    ...(tab?.markIds ?? []).map((metadataId) => ({
      deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId } } },
    })),
    {
      createDeveloperMetadata: {
        developerMetadata: {
          location: { sheetId },
          metadataKey: FINGERPRINT_KEY,
          metadataValue: fingerprint,
          visibility: 'DOCUMENT',
        },
      },
    },
  ]
}

export function createAccountingSheet({
  call,
  spreadsheetId,
}: {
  call: GoogleAsk
  spreadsheetId: string
}): AccountingSheet {
  let sheetUrl = `${SHEETS_ENDPOINT}/${encodeURIComponent(spreadsheetId)}`

  return {
    async tabs(signal) {
      let url = new URL(sheetUrl)
      url.searchParams.set(
        'fields',
        'sheets(properties(sheetId,title,gridProperties(columnCount,rowCount)),developerMetadata(metadataId,metadataKey,metadataValue))',
      )
      let answer = await call.ask('a look at the accountant’s sheet', { signal, url })
      if (answer.status !== 'ok') return answer
      let sheets = recordsIn(recordIn(answer.value.body)['sheets'])
      let byName = new Map(
        sheets.map((sheet) => [String(recordIn(sheet['properties'])['title']), yearTab(sheet)]),
      )
      let takenIds = new Set([...byName.values()].map(({ id }) => id))
      return { status: 'ok', value: { byName, takenIds } }
    },

    async write(years, { byName, takenIds }) {
      let taken = new Set(takenIds)
      let requests = years.flatMap((year) => {
        let tab = byName.get(String(year.year)) ?? null
        /* The year itself, unless a tab a person renamed has it already. */
        let newId = year.year
        while (taken.has(newId)) newId += 1
        if (tab === null) taken.add(newId)
        return yearRequests(year, tab, newId)
      })
      let url = new URL(`${sheetUrl}:batchUpdate`)
      url.searchParams.set('fields', 'spreadsheetId')
      let answer = await call.ask('a write of the accountant’s sheet', {
        body: { requests },
        method: 'POST',
        signal: AbortSignal.timeout(WRITE_TIME_LIMIT_MS),
        url,
      })
      return answer.status === 'ok' ? { status: 'ok', value: null } : answer
    },
  }
}
