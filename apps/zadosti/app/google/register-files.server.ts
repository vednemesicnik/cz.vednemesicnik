import type { GoogleAnswer, GoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { recordIn, recordsIn, textIn } from '@vednemesicnik/server-kit/google/google-json.ts'

import type { ScanType } from '../domain/declaration-scan.ts'

const FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files'
const FOLDER_TYPE = 'application/vnd.google-apps.folder'

/** Drive's answer to a second file under an ID that has one. */
const ID_TAKEN = 409

/** A signed declaration as it is stored on the shared drive. */
export type RegisterFile = {
  bytes: Uint8Array<ArrayBuffer>
  folderId: string
  /** The ID Drive gave out beforehand, under which the file can be stored once only. */
  id: string
  name: string
  type: ScanType
}

/** What Drive has under an ID: a file in the bin is `binned`, since the bin empties by itself. */
export type FileStanding = 'binned' | 'missing' | 'stored'

/** The folder of the members' signed declarations on the shared drive. */
export type RegisterFiles = {
  look(id: string, signal: AbortSignal): Promise<GoogleAnswer<FileStanding>>
  /** An ID for a file that is not stored yet. */
  newId(signal: AbortSignal): Promise<GoogleAnswer<string>>
  /** Stores the file under its ID; `taken` says that Drive refused the ID as a used one. */
  store(file: RegisterFile, signal: AbortSignal): Promise<GoogleAnswer<'stored' | 'taken'>>
  /** The year's folder, made when there is none; one a person made is used. */
  yearFolder(year: number, signal: AbortSignal): Promise<GoogleAnswer<string>>
}

/** Where a member's declaration opens, as the sheet links it. */
export function registerFileUrl(id: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`
}

/** Every call names a file of a shared drive, which Drive hides from one that does not say so. */
function filesUrl(address: string, parameters: Record<string, string>): URL {
  let url = new URL(address)
  url.searchParams.set('supportsAllDrives', 'true')
  for (let [name, value] of Object.entries(parameters)) url.searchParams.set(name, value)
  return url
}

/**
 * The address of a call that makes a file or a folder, for the drive's members only: the domain may
 * open new files to everybody in it who has the link.
 */
function newFileUrl(address: string, parameters: Record<string, string> = {}): URL {
  return filesUrl(address, { fields: 'id', ignoreDefaultVisibility: 'true', ...parameters })
}

/** @param options.folderId The folder that holds a folder for each year. */
export function createRegisterFiles({
  call,
  folderId,
}: {
  call: GoogleAsk
  folderId: string
}): RegisterFiles {
  /* The year's first two declarations may be filed at once, and would make a folder each. */
  let pendingFolders = new Map<number, Promise<GoogleAnswer<string>>>()

  async function findOrMakeFolder(
    year: number,
    signal: AbortSignal,
  ): Promise<GoogleAnswer<string>> {
    let listed = await call.ask('a look for a year’s folder', {
      signal,
      url: filesUrl(FILES_ENDPOINT, {
        fields: 'files(id)',
        includeItemsFromAllDrives: 'true',
        orderBy: 'createdTime',
        q: `'${folderId}' in parents and name = '${year}' and mimeType = '${FOLDER_TYPE}' and trashed = false`,
      }),
    })
    if (listed.status !== 'ok') return listed
    let found = textIn(recordsIn(recordIn(listed.value.body)['files'])[0]?.['id'])
    if (found !== null) return { status: 'ok', value: found }

    let made = await call.ask('a new folder for a year', {
      body: { mimeType: FOLDER_TYPE, name: String(year), parents: [folderId] },
      method: 'POST',
      signal,
      url: newFileUrl(FILES_ENDPOINT),
    })
    if (made.status !== 'ok') return made
    let id = textIn(recordIn(made.value.body)['id'])
    return id === null
      ? call.refuse('Google gave no ID of a new folder')
      : { status: 'ok', value: id }
  }

  return {
    async look(id, signal) {
      let url = filesUrl(`${FILES_ENDPOINT}/${encodeURIComponent(id)}`, { fields: 'id,trashed' })
      let answer = await call.ask('a look at a declaration', { signal, url }, { accepted: [404] })
      if (answer.status !== 'ok') return answer
      if (answer.value.code === 404) return { status: 'ok', value: 'missing' }
      let isBinned = recordIn(answer.value.body)['trashed'] === true
      return { status: 'ok', value: isBinned ? 'binned' : 'stored' }
    },

    async newId(signal) {
      let url = new URL(`${FILES_ENDPOINT}/generateIds`)
      url.searchParams.set('count', '1')
      let answer = await call.ask('a new file’s ID', { signal, url })
      if (answer.status !== 'ok') return answer
      let ids = recordIn(answer.value.body)['ids']
      let id = Array.isArray(ids) ? textIn(ids[0]) : null
      return id === null
        ? call.refuse('Google gave no ID for a new file')
        : { status: 'ok', value: id }
    },

    async store({ bytes, folderId: parent, id, name, type }, signal) {
      let begun = await call.ask(
        'the start of an upload',
        {
          body: { id, mimeType: type, name, parents: [parent] },
          headers: {
            'X-Upload-Content-Length': String(bytes.byteLength),
            'X-Upload-Content-Type': type,
          },
          method: 'POST',
          signal,
          url: newFileUrl(UPLOAD_ENDPOINT, { uploadType: 'resumable' }),
        },
        { accepted: [ID_TAKEN] },
      )
      if (begun.status === 'unanswered') {
        /* Only the bytes make a file, and none were sent. */
        return { status: 'refused' }
      }
      if (begun.status !== 'ok') return begun
      if (begun.value.code === ID_TAKEN) return { status: 'ok', value: 'taken' }
      let session = URL.parse(begun.value.location ?? '')
      if (session?.origin !== new URL(UPLOAD_ENDPOINT).origin) {
        return call.refuse('Google gave no address to upload a declaration to')
      }

      let stored = await call.ask(
        'an upload',
        { body: bytes, headers: { 'Content-Type': type }, method: 'PUT', signal, url: session },
        { accepted: [ID_TAKEN] },
      )
      if (stored.status !== 'ok') return stored
      return { status: 'ok', value: stored.value.code === ID_TAKEN ? 'taken' : 'stored' }
    },

    async yearFolder(year, signal) {
      let pending = pendingFolders.get(year)
      if (pending !== undefined) return pending
      let asked = findOrMakeFolder(year, signal).finally(() => pendingFolders.delete(year))
      pendingFolders.set(year, asked)
      return asked
    },
  }
}
