import type { SheetCell } from '@vednemesicnik/server-kit/google/sheet-cells.ts'

/** How the fake sheet answers. A `lost` write is done, but its answer never comes. */
export type FakeSheetMode = 'answers' | 'lost' | 'refused' | 'silent' | 'write-refused'

export type FakeTab = {
  columnCount: number
  frozenRowCount: number
  id: number
  marks: { id: number; key: string; value: string }[]
  rowCount: number
  /** The rows with something in them, the header first. */
  rows: readonly (readonly SheetCell[])[]
}

export type FakeAccountingSheet = {
  /** Google's Sheets, as the app calls them. */
  fetch: typeof globalThis.fetch
  readonly mode: FakeSheetMode
  setMode(mode: FakeSheetMode): void
  /** The tabs by their names; a test adds or renames one as a person would. */
  tabs: Map<string, FakeTab>
  /** How many times the sheet was written. */
  readonly writes: number
}

type FakeRequest = Record<string, any>

function refusal(code: number, reason: string): Response {
  return Response.json({ error: { code, errors: [{ reason }] } }, { status: code })
}

/** What a person reads in a cell of the fake sheet: a number stands as the sheet counts it. */
export function fakeCellText({ userEnteredValue }: SheetCell): string {
  return String(Object.values(userEnteredValue ?? {})[0] ?? '')
}

/** The accountant's sheet for the suite and the fake app, in memory. */
export function createFakeAccountingSheet(): FakeAccountingSheet {
  let mode: FakeSheetMode = 'answers'
  let writes = 0
  let lastMark = 0

  /** Carries the requests out on a copy, so a refused one leaves the sheet as it was. */
  function written(tabs: ReadonlyMap<string, FakeTab>, requests: readonly FakeRequest[]) {
    let next = structuredClone(new Map(tabs))
    let tabOf = (id: number) => {
      let tab = [...next.values()].find((each) => each.id === id)
      if (tab === undefined) throw new Error(`No tab has the ID ${id}`)
      return tab
    }
    for (let request of requests) {
      let [[name, body]] = Object.entries(request) as [[string, FakeRequest]]
      if (name === 'addSheet') {
        let { gridProperties, sheetId, title } = body['properties']
        let isTaken = next.has(title) || [...next.values()].some(({ id }) => id === sheetId)
        if (isTaken) throw new Error(`The tab ${title} or its ID is there already`)
        next.set(title, { ...gridProperties, id: sheetId, marks: [], rows: [] })
      } else if (name === 'updateSheetProperties') {
        Object.assign(tabOf(body['properties'].sheetId), body['properties'].gridProperties)
      } else if (name === 'updateCells') {
        let tab = tabOf(body['range'].sheetId)
        let rows = (body['rows'] as { values: SheetCell[] }[]).map(({ values }) => values)
        let isTooWide = rows.some(({ length }) => length > tab.columnCount)
        if (rows.length > tab.rowCount || isTooWide) throw new Error('The rows do not fit the tab')
        tab.rows = rows
      } else if (name === 'deleteDeveloperMetadata') {
        let { metadataId } = body['dataFilter'].developerMetadataLookup
        for (let tab of next.values()) tab.marks = tab.marks.filter(({ id }) => id !== metadataId)
      } else if (name === 'createDeveloperMetadata') {
        let { location, metadataKey: key, metadataValue: value } = body['developerMetadata']
        tabOf(location.sheetId).marks.push({ id: ++lastMark, key, value })
      } else {
        throw new Error(`The fake sheet does not know ${name}`)
      }
    }
    return next
  }

  let sheet: FakeAccountingSheet = {
    fetch: (async (_input, init) => {
      if (mode === 'silent') throw new TypeError('The fake Google did not answer on purpose')
      if (mode === 'refused') return refusal(403, 'forbidden')
      if (init?.method !== 'POST') {
        return Response.json({
          sheets: [...sheet.tabs].map(([title, { columnCount, id, marks, rowCount }]) => ({
            developerMetadata: marks.map((mark) => ({
              metadataId: mark.id,
              metadataKey: mark.key,
              metadataValue: mark.value,
            })),
            properties: { gridProperties: { columnCount, rowCount }, sheetId: id, title },
          })),
        })
      }
      if (mode === 'write-refused') return refusal(403, 'forbidden')
      try {
        sheet.tabs = written(sheet.tabs, JSON.parse(String(init.body)).requests)
      } catch (error) {
        console.error(`The fake sheet refused a write: ${String(error)}`)
        return refusal(400, 'badRequest')
      }
      writes += 1
      if (mode === 'lost') throw new TypeError('The fake Google lost its answer on purpose')
      return Response.json({ spreadsheetId: 'fake' })
    }) satisfies typeof globalThis.fetch,
    get mode() {
      return mode
    },
    setMode(next) {
      mode = next
    },
    tabs: new Map(),
    get writes() {
      return writes
    },
  }
  return sheet
}
