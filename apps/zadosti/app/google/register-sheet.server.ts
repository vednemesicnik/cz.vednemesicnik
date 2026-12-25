import { randomInt } from 'node:crypto'
import { recordIn, recordsIn } from '@vednemesicnik/server-kit/google/google-json.ts'

import type { RegisterAnswer, RegisterCall } from './register-call.server.ts'
import { REGISTER_COLUMNS, type RegisterEntry, registerRow, SENT_COLUMN } from './register-row.ts'

const SHEETS_ENDPOINT = 'https://sheets.googleapis.com/v4/spreadsheets'

/** The tab the members are on. */
const TAB = 'Přihlášky'

/** The name every mark of the app's carries in the sheet, for whoever looks into its metadata. */
const MARK_KEY = 'zadosti-admission'

/** Where the tab has its columns now: a person may move them or add one. */
export type RegisterLayout = { header: readonly string[]; tabId: number }

/**
 * The members' sheet. The app writes rows and never reads one back: it reads the names of the
 * columns, the days in `Datum podání` to find the last row, and its own marks on the rows.
 */
export type RegisterSheet = {
  /** Whether a row carries the mark. */
  hasRow(mark: number, signal: AbortSignal): Promise<RegisterAnswer<boolean>>
  layout(signal: AbortSignal): Promise<RegisterAnswer<RegisterLayout>>
  /** Writes one row under the last one, with its mark, whole or not at all. */
  write(
    row: { entry: RegisterEntry; layout: RegisterLayout; mark: number },
    signal: AbortSignal,
  ): Promise<RegisterAnswer<null>>
}

/** A number for a row that is not written yet, which the sheet takes once only. */
export function newRowMark(): number {
  return randomInt(1, 2 ** 31 - 1)
}

/** Where the sheet opens for a person. */
export function registerSheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`
}

/** `A`, `Z`, `AA`: the letters of a column counted from 0. */
export function columnLetters(index: number): string {
  let letter = String.fromCharCode(65 + (index % 26))
  return index < 26 ? letter : `${columnLetters(Math.floor(index / 26) - 1)}${letter}`
}

export function createRegisterSheet({
  call,
  spreadsheetId,
}: {
  call: RegisterCall
  spreadsheetId: string
}): RegisterSheet {
  let sheetUrl = (path: string) =>
    new URL(`${SHEETS_ENDPOINT}/${encodeURIComponent(spreadsheetId)}${path}`)

  /** The number of the first row under the last filled one, counted from 0. */
  async function nextRow(
    { header }: RegisterLayout,
    signal: AbortSignal,
  ): Promise<RegisterAnswer<number>> {
    let letters = columnLetters(header.indexOf(SENT_COLUMN))
    let range = `'${TAB}'!${letters}2:${letters}`
    let answer = await call.ask('a look for the last row', {
      signal,
      url: sheetUrl(`/values/${encodeURIComponent(range)}`),
    })
    if (answer.status !== 'ok') return answer
    let values = recordIn(answer.value.body)['values']
    let days = Array.isArray(values) ? values : []
    let last = days.findLastIndex((row) => Array.isArray(row) && String(row[0] ?? '').trim() !== '')
    return { status: 'ok', value: last + 2 }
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
            fields: 'userEnteredValue,userEnteredFormat.numberFormat,dataValidation',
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
      let answer = await call.ask('a new row', { body: { requests }, method: 'POST', signal, url })
      return answer.status === 'ok' ? { status: 'ok', value: null } : answer
    },
  }
}
