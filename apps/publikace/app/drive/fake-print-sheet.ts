import type { FakeList } from './fake-drive.server.ts'

/**
 * The Sheets requests that write a list with its looks in one batch, as the _Podklady_ sheet is
 * written, for the fake Drive.
 */

type FakeCell = {
  userEnteredFormat?: {
    backgroundColor?: unknown
    numberFormat?: unknown
    textFormat?: { link?: { uri: string } }
  }
  userEnteredValue?: { formulaValue?: string; numberValue?: number; stringValue?: string }
}

type UpdateCells = {
  fields: string
  range: { sheetId: number }
  rows: { values: FakeCell[] }[]
}

function valueOf({ userEnteredValue: value }: FakeCell): number | string {
  return value?.formulaValue ?? value?.stringValue ?? value?.numberValue ?? ''
}

/** Applies a request to the lists, or says why the Sheets API would refuse it. */
export function applySheetRequest(
  kind: string | undefined,
  request: Record<string, unknown> | undefined,
  lists: FakeList[],
): string | null {
  if (kind === 'updateSpreadsheetProperties' || kind === 'autoResizeDimensions') return null
  if (kind !== 'updateCells') return `unexpected request ${String(kind)}`

  let { range, rows } = request as UpdateCells
  let list = lists.find((each) => each.sheetId === range.sheetId)
  if (list === undefined) return 'no such sheet'
  if (rows.length > list.rowCount) return 'the rows do not fit into the grid'
  let [header, ...body] = rows
  /* The range is the whole list, so what the rows leave out is cleared. */
  list.cells = rows.map(({ values }) => values.map(valueOf))
  list.links = rows.map(({ values }) =>
    values.map((cell) => cell.userEnteredFormat?.textFormat?.link?.uri ?? null),
  )
  list.isHeaderStyled =
    header?.values.every((cell) => cell.userEnteredFormat?.backgroundColor !== undefined) ?? false
  list.dateColumns = [
    ...new Set(
      body.flatMap(({ values }) =>
        values.flatMap((cell, column) =>
          cell.userEnteredFormat?.numberFormat === undefined ? [] : [column],
        ),
      ),
    ),
  ]
  return null
}
