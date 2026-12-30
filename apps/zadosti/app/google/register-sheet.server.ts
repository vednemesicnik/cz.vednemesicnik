import { randomInt } from 'node:crypto'
import type { GoogleAnswer, GoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { recordIn, recordsIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import { SHEET_CELL_FIELDS } from '@vednemesicnik/server-kit/google/sheet-cells.ts'

import { registerFileUrl } from './register-files.server.ts'
import { FILE_COLUMN, REGISTER_COLUMNS, type RegisterEntry, registerRow } from './register-row.ts'

const SHEETS_ENDPOINT = 'https://sheets.googleapis.com/v4/spreadsheets'

/** The tab the members are on. */
const TAB = 'Členové'

/**
 * The write of a row has a limit of its own: cut off just after it was sent, the row could land
 * after a repeat has looked for it.
 */
const WRITE_TIME_LIMIT_MS = 15_000

/** The name every mark of the app's carries in the sheet, for whoever looks into its metadata. */
const MARK_KEY = 'zadosti-admission'

/** Where the tab has its columns now: a person may move them or add one. */
export type RegisterLayout = { header: readonly string[]; tabId: number }

/**
 * The members' sheet, which people write into too. The app adds rows and changes only its own, found
 * by their marks. To add one it reads the whole tab, but only to see which row is the last
 * and that no column has moved.
 */
export type RegisterSheet = {
  /** Whether a row carries the mark. */
  hasRow(mark: number, signal: AbortSignal): Promise<GoogleAnswer<boolean>>
  layout(signal: AbortSignal): Promise<GoogleAnswer<RegisterLayout>>
  /** Links another file as the declaration in the row that carries the mark. */
  linkFile(
    row: { fileId: string; layout: RegisterLayout; mark: number },
    signal: AbortSignal,
  ): Promise<GoogleAnswer<null>>
  /**
   * Writes one row under the last one, with its mark, whole or not at all.
   *
   * @param signal Ends the look for the last row; the write itself has a limit of its own.
   */
  write(
    row: { entry: RegisterEntry; layout: RegisterLayout; mark: number },
    signal: AbortSignal,
  ): Promise<GoogleAnswer<null>>
}

/** A number for a row that is not written yet, which the sheet takes once only. */
export function newRowMark(): number {
  return randomInt(1, 2 ** 31 - 1)
}

/** Where the sheet opens for a person. */
export function registerSheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`
}

export function createRegisterSheet({
  call,
  spreadsheetId,
}: {
  call: GoogleAsk
  spreadsheetId: string
}): RegisterSheet {
  let sheetUrl = (path: string) =>
    new URL(`${SHEETS_ENDPOINT}/${encodeURIComponent(spreadsheetId)}${path}`)

  /** The number of the first row under the last filled one, counted from 0. */
  async function nextRow(
    { header }: RegisterLayout,
    signal: AbortSignal,
  ): Promise<GoogleAnswer<number>> {
    let url = sheetUrl(`/values/${encodeURIComponent(`'${TAB}'`)}`)
    url.searchParams.set('fields', 'values')
    let answer = await call.ask('a look for the last row', { signal, url })
    if (answer.status !== 'ok') return answer
    let values = recordIn(answer.value.body)['values']
    let rows = (Array.isArray(values) ? values : []).map((row) =>
      (Array.isArray(row) ? row : []).map((cell) => String(cell ?? '').trim()),
    )
    /* Somebody may have moved a column since the layout was read; a repeat reads it anew. */
    if (header.some((name, index) => name !== (rows[0]?.[index] ?? ''))) {
      return { status: 'refused' }
    }
    /* A person may leave any cell of a row empty, so a row counts by whichever one is filled. */
    let last = rows.findLastIndex((row) => row.some((cell) => cell !== ''))
    return { status: 'ok', value: last + 1 }
  }

  return {
    async hasRow(mark, signal) {
      let answer = await call.ask('a look for a row’s mark', {
        body: { dataFilters: [{ developerMetadataLookup: { metadataId: mark } }] },
        method: 'POST',
        signal,
        url: sheetUrl('/developerMetadata:search'),
      })
      if (answer.status !== 'ok') return answer
      let found = recordsIn(recordIn(answer.value.body)['matchedDeveloperMetadata'])
      return { status: 'ok', value: found.length > 0 }
    },

    async layout(signal) {
      let url = sheetUrl('')
      url.searchParams.set('ranges', `'${TAB}'!1:1`)
      url.searchParams.set(
        'fields',
        'sheets(properties(sheetId),data(rowData(values(formattedValue))))',
      )
      let answer = await call.ask('a look at the members’ sheet', { signal, url })
      if (answer.status !== 'ok') return answer
      let tab = recordsIn(recordIn(answer.value.body)['sheets'])[0] ?? {}
      let tabId = recordIn(tab['properties'])['sheetId']
      let [firstRow] = recordsIn(recordsIn(tab['data'])[0]?.['rowData'])
      let cells = firstRow?.['values']
      let header = (Array.isArray(cells) ? cells : []).map((cell) =>
        String(recordIn(cell)['formattedValue'] ?? '').trim(),
      )
      let missing = REGISTER_COLUMNS.filter((name) => !header.includes(name))
      if (typeof tabId !== 'number' || missing.length > 0) {
        return call.refuse(`The members’ sheet lacks a column: ${missing.join(', ')}`)
      }
      return { status: 'ok', value: { header, tabId } }
    },

    async linkFile({ fileId, layout, mark }, signal) {
      /* Found by the mark, wherever the row is by now; Google leaves a cell that is `null` alone. */
      let values = layout.header.map((name) =>
        name === FILE_COLUMN ? registerFileUrl(fileId) : null,
      )
      let url = sheetUrl('/values:batchUpdateByDataFilter')
      url.searchParams.set('fields', 'responses(updatedRange)')
      let answer = await call.ask('a new link in a row', {
        body: {
          data: [
            {
              dataFilter: { developerMetadataLookup: { metadataId: mark } },
              majorDimension: 'ROWS',
              values: [values],
            },
          ],
          valueInputOption: 'RAW',
        },
        method: 'POST',
        signal,
        url,
      })
      if (answer.status !== 'ok') return answer
      /* The row may have been deleted since it was looked for. */
      let isLinked = recordsIn(recordIn(answer.value.body)['responses']).length === 1
      return isLinked ? { status: 'ok', value: null } : { status: 'refused' }
    },

    async write({ entry, layout, mark }, signal) {
      let next = await nextRow(layout, signal)
      /* Only a read went unanswered, so the row is not written. */
      if (next.status === 'unanswered') return { status: 'refused' }
      if (next.status !== 'ok') return next
      let rowIndex = next.value
      let range = {
        dimension: 'ROWS',
        endIndex: rowIndex + 1,
        sheetId: layout.tabId,
        startIndex: rowIndex,
      }
      /* A new row, never one that is there: somebody may be adding or deleting rows meanwhile. */
      let requests = [
        { insertDimension: { inheritFromBefore: rowIndex > 1, range } },
        {
          updateCells: {
            fields: SHEET_CELL_FIELDS,
            rows: [{ values: registerRow(layout.header, entry) }],
            start: { columnIndex: 0, rowIndex, sheetId: layout.tabId },
          },
        },
        {
          createDeveloperMetadata: {
            developerMetadata: {
              location: { dimensionRange: range },
              metadataId: mark,
              metadataKey: MARK_KEY,
              visibility: 'DOCUMENT',
            },
          },
        },
      ]
      let url = sheetUrl(':batchUpdate')
      url.searchParams.set('fields', 'spreadsheetId')
      let answer = await call.ask('a new row', {
        body: { requests },
        method: 'POST',
        signal: AbortSignal.timeout(WRITE_TIME_LIMIT_MS),
        url,
      })
      return answer.status === 'ok' ? { status: 'ok', value: null } : answer
    },
  }
}
