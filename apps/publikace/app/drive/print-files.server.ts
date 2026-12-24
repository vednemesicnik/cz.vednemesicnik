import { COPY_PROPERTY } from '../domain/print-handoff.ts'
import type { Bytes } from './artwork-files.server.ts'
import {
  createDriveCall,
  describe,
  escapeQuery,
  FILES_ENDPOINT,
  FOLDER_TYPE,
  readJson,
  SPREADSHEET_TYPE,
  UPLOAD_ENDPOINT,
} from './http.server.ts'
import { instant, type Json, list, record, text } from './strict-json.ts'

/**
 * The calls the print handoff makes of Drive as `publikace.app@`. Every file it makes carries its tag
 * under `COPY_PROPERTY` from the moment it exists, and is found by the tag, never by a name. An
 * artwork is only ever copied by Drive itself; the one content that comes through here is a text's
 * new version on its way into the Doc the designer has open.
 *
 * A call that fails throws, with what failed and Google's answer but no name and no content. The
 * two whose failure the caller has to tell apart say how they ended instead (`Outcome`).
 */

export type PrintFile = {
  /**
   * The later of the file's creation and its modification. A copy keeps the modification of the
   * artwork it was copied from, so only its creation says when it reached the folder; a text
   * replaced in place keeps its creation.
   */
  changedAt: Temporal.Instant
  createdAt: Temporal.Instant
  id: string
  isBinned: boolean
  modifiedAt: Temporal.Instant
  name: string
  tag: string | null
}

/**
 * `refused`: Drive answered that it will not do it, and did not. `busy`: it did not do it now, such
 * as past a limit. `unknown`: no answer, or one that does not say, so it may have done it.
 */
export type Outcome =
  | { file: PrintFile; kind: 'done' }
  | { error: string; kind: 'busy' | 'refused' | 'unknown' }

export type PrintFiles = {
  /** Moves a file to the shared drive's bin; one already gone counts as done. */
  bin(fileId: string): Promise<void>
  /** Gives a file another name, another tag, or both at once. */
  change(fileId: string, changes: { name?: string; tag?: string }): Promise<PrintFile>
  /** What a folder holds outside the bin, oldest first. */
  childrenOf(folderId: string): Promise<PrintFile[]>
  /** A copy made by Drive, of a Doc without its comments and suggestions. */
  copy(fileId: string, to: { name: string; parentId: string; tag: string }): Promise<Outcome>
  createFolder(to: { name: string; parentId: string; tag: string }): Promise<PrintFile>
  createSheet(to: { name: string; parentId: string; tag: string }): Promise<PrintFile>
  /** A Doc as .docx, or `null` for one longer than `MAX_TEXT_BYTES`. */
  exportDocx(docId: string): Promise<Bytes | null>
  /** The file, in the bin or not, or `null` for one that is gone. */
  fileOf(fileId: string): Promise<PrintFile | null>
  /** Whether the Doc's text changed after the moment. A comment or a rename makes no revision. */
  isRevisedSince(docId: string, since: Temporal.Instant): Promise<boolean>
  /** Puts the .docx in place of the Doc's whole content, so that its link stays. */
  replaceDoc(docId: string, docx: Bytes, changes: { name: string; tag: string }): Promise<Outcome>
}

export type PrintFilesOptions = {
  accessToken: string
  fetch?: typeof globalThis.fetch
}

/** What Drive exports a Doc up to. The text is held whole, so this bounds the memory too. */
export const MAX_TEXT_BYTES = 10 * 1024 * 1024

/** A long text takes Google longer to convert than any other call takes to answer. */
const TEXT_TIMEOUT_MS = 60_000

const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const FILE_FIELDS = 'id,name,appProperties,createdTime,modifiedTime,trashed'

function printFile(file: Json): PrintFile {
  let createdAt = instant(file['createdTime'])
  let modifiedAt = instant(file['modifiedTime'])
  let tag = record(file['appProperties'] ?? {})[COPY_PROPERTY]
  return {
    changedAt: Temporal.Instant.compare(createdAt, modifiedAt) > 0 ? createdAt : modifiedAt,
    createdAt,
    id: text(file['id']),
    isBinned: file['trashed'] === true,
    modifiedAt,
    name: text(file['name']),
    tag: tag === undefined ? null : text(tag),
  }
}

/** Google answers 403 both for what is not allowed and for what is too much at once. */
function isPastLimit(body: Json): boolean {
  return /rateLimitExceeded|quotaExceeded|dailyLimitExceeded|sharingRateLimit/i.test(
    JSON.stringify(body['error'] ?? ''),
  )
}

export function createPrintFiles(options: PrintFilesOptions): PrintFiles {
  let call = createDriveCall(options.accessToken, options.fetch ?? globalThis.fetch)

  function fileUrl(path: string, endpoint = FILES_ENDPOINT): URL {
    let url = new URL(`${endpoint}${path}`)
    url.searchParams.set('supportsAllDrives', 'true')
    url.searchParams.set('fields', FILE_FIELDS)
    return url
  }

  /** What `read` makes of the answer, or a throw. */
  async function answerOf<Answer>(
    what: string,
    response: Response | null,
    read: (body: Json) => Answer,
  ): Promise<Answer> {
    if (response === null) throw new Error(`${what}: no answer`)
    if (!response.ok) throw new Error(`${what}: ${describe(response, await readJson(response))}`)
    try {
      return read(record(await response.json()))
    } catch {
      /* Without the error's own message: a parser quotes the text it stopped at. */
      throw new Error(`${what}: the answer was cut short or not in the expected shape`)
    }
  }

  async function outcomeOf(what: string, response: Response | null): Promise<Outcome> {
    if (response !== null && response.status >= 400 && response.status < 500) {
      let body = await readJson(response)
      let error = `${what}: ${describe(response, body)}`
      let isBusy = [401, 408, 429].includes(response.status) || isPastLimit(body)
      return { error, kind: isBusy ? 'busy' : 'refused' }
    }
    try {
      return { file: await answerOf(what, response, printFile), kind: 'done' }
    } catch (error) {
      return { error: error instanceof Error ? error.message : what, kind: 'unknown' }
    }
  }

  function jsonRequest(method: 'PATCH' | 'POST', body: Json): RequestInit {
    return {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      method,
    }
  }

  function placed({ name, parentId, tag }: { name: string; parentId: string; tag: string }): Json {
    return { appProperties: { [COPY_PROPERTY]: tag }, name, parents: [parentId] }
  }

  function changed({ name, tag }: { name?: string; tag?: string }): Json {
    return {
      ...(name === undefined ? {} : { name }),
      ...(tag === undefined ? {} : { appProperties: { [COPY_PROPERTY]: tag } }),
    }
  }

  async function create(
    what: string,
    mimeType: string,
    to: { name: string; parentId: string; tag: string },
  ): Promise<PrintFile> {
    let request = jsonRequest('POST', { ...placed(to), mimeType })
    return answerOf(what, await call(what, fileUrl(''), request), printFile)
  }

  return {
    async bin(fileId) {
      let what = 'a copy was not moved to the bin'
      let url = fileUrl(`/${encodeURIComponent(fileId)}`)
      let response = await call(what, url, jsonRequest('PATCH', { trashed: true }))
      if (response?.status === 404) return
      await answerOf(what, response, printFile)
    },

    async change(fileId, changes) {
      let what = 'a copy was not renamed or tagged'
      let url = fileUrl(`/${encodeURIComponent(fileId)}`)
      return answerOf(
        what,
        await call(what, url, jsonRequest('PATCH', changed(changes))),
        printFile,
      )
    },

    async childrenOf(folderId) {
      let what = 'a print folder was not listed'
      let files: PrintFile[] = []
      let pageToken: string | null = null
      do {
        let url = fileUrl('')
        url.searchParams.set('fields', `nextPageToken,incompleteSearch,files(${FILE_FIELDS})`)
        url.searchParams.set('includeItemsFromAllDrives', 'true')
        url.searchParams.set('pageSize', '1000')
        url.searchParams.set('q', `'${escapeQuery(folderId)}' in parents and trashed = false`)
        if (pageToken !== null) url.searchParams.set('pageToken', pageToken)
        let page: { files: PrintFile[]; next: string | null } = await answerOf(
          what,
          await call(what, url),
          (body) => {
            /* A copy missing here would be made a second time, so an answer that may lack some is
               no answer. */
            if (!Array.isArray(body['files']) || body['incompleteSearch'] === true) {
              throw new TypeError('expected every file')
            }
            let next = body['nextPageToken']
            return {
              files: list(body['files']).map(printFile),
              next: next === undefined ? null : text(next),
            }
          },
        )
        files.push(...page.files)
        pageToken = page.next
      } while (pageToken !== null)
      return files.sort((one, other) => Temporal.Instant.compare(one.createdAt, other.createdAt))
    },

    async copy(fileId, to) {
      let what = 'a file was not copied'
      let url = fileUrl(`/${encodeURIComponent(fileId)}/copy`)
      url.searchParams.set('copyComments', 'false')
      return outcomeOf(what, await call(what, url, jsonRequest('POST', placed(to))))
    },

    createFolder: (to) => create('a folder was not created', FOLDER_TYPE, to),
    createSheet: (to) => create('the Podklady sheet was not created', SPREADSHEET_TYPE, to),

    async exportDocx(docId) {
      let what = 'a text was not exported'
      let url = new URL(`${FILES_ENDPOINT}/${encodeURIComponent(docId)}/export`)
      url.searchParams.set('mimeType', DOCX_TYPE)
      let response = await call(what, url, { signal: AbortSignal.timeout(TEXT_TIMEOUT_MS) })
      if (response === null) throw new Error(`${what}: no answer`)
      if (!response.ok || response.body === null) {
        let body = await readJson(response)
        if (/exportSizeLimitExceeded/.test(JSON.stringify(body))) return null
        throw new Error(`${what}: ${describe(response, body)}`)
      }
      let chunks: Uint8Array[] = []
      let size = 0
      try {
        for await (let chunk of response.body) {
          size += chunk.byteLength
          if (size > MAX_TEXT_BYTES) return null
          chunks.push(chunk)
        }
      } catch {
        throw new Error(`${what}: the answer was cut short`)
      }
      let bytes = new Uint8Array(size)
      let offset = 0
      for (let chunk of chunks) {
        bytes.set(chunk, offset)
        offset += chunk.byteLength
      }
      return bytes
    },

    async fileOf(fileId) {
      let what = 'a file was not looked up'
      let response = await call(what, fileUrl(`/${encodeURIComponent(fileId)}`))
      if (response?.status === 404) return null
      return answerOf(what, response, printFile)
    },

    /* `ArtworkFiles.revisionTimesOf` takes an answer without a list for no revision, which serves a
       screen. Here that would send an unapproved text to print. */
    async isRevisedSince(docId, since) {
      let what = 'the revisions of a Doc were not read'
      let pageToken: string | null = null
      do {
        let url = new URL(`${FILES_ENDPOINT}/${encodeURIComponent(docId)}/revisions`)
        url.searchParams.set('fields', 'nextPageToken,revisions(modifiedTime)')
        url.searchParams.set('pageSize', '1000')
        if (pageToken !== null) url.searchParams.set('pageToken', pageToken)
        let page: { isRevised: boolean; next: string | null } = await answerOf(
          what,
          await call(what, url),
          (body) => {
            if (!Array.isArray(body['revisions'])) throw new TypeError('expected revisions')
            let next = body['nextPageToken']
            return {
              isRevised: list(body['revisions']).some(
                (revision) =>
                  Temporal.Instant.compare(instant(revision['modifiedTime']), since) > 0,
              ),
              next: next === undefined ? null : text(next),
            }
          },
        )
        if (page.isRevised) return true
        pageToken = page.next
      } while (pageToken !== null)
      return false
    },

    async replaceDoc(docId, docx, changes) {
      let what = 'a text was not replaced in place'
      let url = fileUrl(`/${encodeURIComponent(docId)}`, UPLOAD_ENDPOINT)
      url.searchParams.set('uploadType', 'resumable')
      let request = jsonRequest('PATCH', changed(changes))
      let session = await call(what, url, {
        ...request,
        headers: {
          ...request.headers,
          'X-Upload-Content-Length': String(docx.byteLength),
          'X-Upload-Content-Type': DOCX_TYPE,
        },
      })
      let location = session?.ok ? session.headers.get('Location') : null
      if (location === null) return outcomeOf(what, session)
      return outcomeOf(
        what,
        await call(what, new URL(location), {
          body: docx,
          headers: { 'Content-Type': DOCX_TYPE },
          method: 'PUT',
          signal: AbortSignal.timeout(TEXT_TIMEOUT_MS),
        }),
      )
    },
  }
}
