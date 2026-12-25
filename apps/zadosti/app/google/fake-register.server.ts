import type { ConsentAnswers } from './app-account.server.ts'
import { REGISTER_COLUMNS } from './register-row.ts'

/**
 * How the fake Drive and Sheets answer a recording. A write that is `lost` gets no answer: one lost
 * `before` it was done, the other `after`.
 */
export type FakeRegisterMode =
  | 'answers'
  | 'column-missing'
  | 'file-lost-after'
  | 'file-lost-before'
  | 'file-refused'
  | 'refused'
  | 'row-lost-after'
  | 'row-lost-before'
  | 'row-refused'
  | 'silent'

type FakeCell = { userEnteredValue?: Record<string, boolean | number | string> }

/** A row of the fake sheet: a person's own, or one the app wrote with its mark. */
export type FakeRow = { mark: number | null; values: (boolean | number | string)[] }

export type FakeFile = {
  folderId: string
  id: string
  isBinned: boolean
  name: string
  size: number
  type: string
}

export type FakeRegister = {
  /** Google's Drive and Sheets, as the app calls them. */
  fetch: typeof globalThis.fetch
  /** Every declaration stored, in order; a test bins or deletes one as a person would. */
  files: FakeFile[]
  /** The year folders by their names, a person's own among them. */
  readonly folders: ReadonlyMap<string, string>
  /** The sheet's columns; a test moves them as a person would. */
  header: string[]
  readonly mode: FakeRegisterMode
  /** The names of the files and folders made with the domain's own visibility. */
  readonly openToDomain: readonly string[]
  /** The rows under the header; a test adds or deletes them as a person would. */
  rows: FakeRow[]
  setMode(mode: FakeRegisterMode): void
}

const TAB_ID = 7

function refusal(code: number, reason: string): Response {
  return Response.json({ error: { code, errors: [{ reason }] } }, { status: code })
}

/** The members' sheet and the shared drive for the suite and the fake app, in memory. */
export function createFakeRegister(): FakeRegister {
  let mode: FakeRegisterMode = 'answers'
  let folders = new Map<string, string>()
  let uploads = new Map<string, Omit<FakeFile, 'isBinned' | 'size'>>()
  let openToDomain: string[] = []
  let count = 0
  let register: FakeRegister = {
    fetch: (async (input, init) => {
      let answer = await answerTo(new URL(String(input)), init ?? {})
      if (answer === null) throw new TypeError('The fake Google did not answer on purpose')
      return answer
    }) satisfies typeof globalThis.fetch,
    files: [],
    folders,
    header: [...REGISTER_COLUMNS, 'Členství ukončeno'],
    get mode() {
      return mode
    },
    openToDomain,
    rows: [],
    setMode(next) {
      mode = next
    },
  }

  /** Does the write unless the mode keeps it from being done; `null` for no answer. */
  function written(what: 'file' | 'row', write: () => Response): Response | null {
    if (mode === `${what}-refused`) return refusal(403, 'forbidden')
    if (mode === `${what}-lost-before`) return null
    let answer = write()
    return mode === `${what}-lost-after` ? null : answer
  }

  function noteVisibility(url: URL, name: string) {
    if (url.searchParams.get('ignoreDefaultVisibility') !== 'true') openToDomain.push(name)
  }

  function answerDrive(url: URL, init: RequestInit): Response | null {
    let { files } = register
    if (url.pathname === '/drive/v3/files/generateIds') {
      return Response.json({ ids: [`fake-file-${++count}`] })
    }
    let upload = url.searchParams.get('upload_id')
    if (upload !== null) {
      return written('file', () => {
        let begun = uploads.get(upload)
        if (begun === undefined) return refusal(404, 'notFound')
        if (files.some(({ id }) => id === begun.id)) return refusal(409, 'fileIdInUse')
        files.push({ ...begun, isBinned: false, size: (init.body as Uint8Array).byteLength })
        return Response.json({ id: begun.id })
      })
    }
    if (url.pathname === '/upload/drive/v3/files') {
      let { id, mimeType, name, parents } = JSON.parse(String(init.body))
      if (files.some((file) => file.id === id)) return refusal(409, 'fileIdInUse')
      noteVisibility(url, name)
      uploads.set(id, { folderId: parents[0], id, name, type: mimeType })
      url.searchParams.set('upload_id', id)
      return new Response(null, { headers: { Location: url.href } })
    }
    if (url.pathname === '/drive/v3/files' && init.method === 'POST') {
      let { name } = JSON.parse(String(init.body))
      noteVisibility(url, name)
      let id = `fake-folder-${++count}`
      folders.set(name, id)
      return Response.json({ id })
    }
    if (url.pathname === '/drive/v3/files') {
      let name = /name = '([^']*)'/.exec(url.searchParams.get('q') ?? '')?.[1] ?? ''
      let id = folders.get(name)
      return Response.json({ files: id === undefined ? [] : [{ id }] })
    }
    let id = url.pathname.split('/').at(-1)
    let file = files.find((each) => each.id === id)
    return file === undefined
      ? refusal(404, 'notFound')
      : Response.json({ id, trashed: file.isBinned })
  }

  function answerSheets(url: URL, init: RequestInit): Response | null {
    let { header, rows } = register
    if (url.pathname.endsWith(':batchUpdate')) {
      return written('row', () => {
        let [insert, update, mark] = JSON.parse(String(init.body)).requests
        let { location, metadataId } = mark.createDeveloperMetadata.developerMetadata
        let inserted = insert.insertDimension.range.startIndex
        /* The header is the sheet's row 0, and `rows` begins under it. */
        if (inserted < 1) throw new Error('A row was inserted over the header')
        if (rows.some((row) => row.mark === metadataId)) return refusal(400, 'badRequest')
        let cells: FakeCell[] = update.updateCells.rows[0].values
        while (rows.length < inserted - 1) rows.push({ mark: null, values: [] })
        rows.splice(inserted - 1, 0, { mark: null, values: [] })
        rows[update.updateCells.start.rowIndex - 1]!.values = cells.map(
          (cell) => Object.values(cell.userEnteredValue ?? {})[0] ?? '',
        )
        rows[location.dimensionRange.startIndex - 1]!.mark = metadataId
        return Response.json({ spreadsheetId: 'fake' })
      })
    }
    if (url.pathname.endsWith('/values:batchUpdateByDataFilter')) {
      return written('row', () => {
        let [{ dataFilter, values }] = JSON.parse(String(init.body)).data
        let row = rows.find(({ mark }) => mark === dataFilter.developerMetadataLookup.metadataId)
        if (row === undefined) return Response.json({})
        row.values = header.map((_, index) => values[0][index] ?? row.values[index] ?? '')
        return Response.json({ responses: [{ updatedRange: 'fake' }] })
      })
    }
    if (url.pathname.endsWith('/developerMetadata:search')) {
      let wanted = JSON.parse(String(init.body)).dataFilters[0].developerMetadataLookup.metadataId
      let found = rows.some(({ mark }) => mark === wanted)
      return Response.json(found ? { matchedDeveloperMetadata: [{}] } : {})
    }
    if (decodeURIComponent(url.pathname).endsWith("/values/'Členové'")) {
      /* As Google: nothing after a row's last filled cell, nor after the last filled row. */
      let shown = [header, ...rows.map(({ values }) => values)].map((values) =>
        values.slice(0, values.findLastIndex((value) => value !== '') + 1),
      )
      return Response.json({
        values: shown.slice(0, shown.findLastIndex((values) => values.length > 0) + 1),
      })
    }
    let names = mode === 'column-missing' ? header.filter((name) => name !== 'Člen od') : header
    let values = names.map((formattedValue) => ({ formattedValue }))
    return Response.json({
      sheets: [{ data: [{ rowData: [{ values }] }], properties: { sheetId: TAB_ID } }],
    })
  }

  async function answerTo(url: URL, init: RequestInit): Promise<Response | null> {
    if (mode === 'silent') return null
    if (mode === 'refused') return refusal(403, 'forbidden')
    return url.hostname === 'sheets.googleapis.com'
      ? answerSheets(url, init)
      : answerDrive(url, init)
  }

  return register
}

const REGISTER_HOSTS = new Set(['sheets.googleapis.com', 'www.googleapis.com'])

/** The fake consent whose account also reaches the fake Drive and Sheets. */
export function withFakeRegister(consent: ConsentAnswers, register: FakeRegister): ConsentAnswers {
  return {
    consent: consent.consent,
    credentials: consent.credentials,
    fetch: async (input, init) => {
      let { hostname } = new URL(String(input))
      return (REGISTER_HOSTS.has(hostname) ? register.fetch : consent.fetch)(input, init)
    },
  }
}
