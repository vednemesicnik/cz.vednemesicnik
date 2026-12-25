import type { Admission, AdmissionStore } from '../data/admissions.server.ts'
import type { MembershipStore } from '../data/memberships.server.ts'
import type { VerifiedRequest } from '../data/requests.server.ts'
import type { ScanFiles } from '../data/scan-files.server.ts'
import { isMinorOn } from '../domain/age.ts'
import { SCAN_EXTENSIONS, type ScanType } from '../domain/declaration-scan.ts'
import { now, pragueDate } from '../domain/time.ts'
import type { RegisterAnswer } from '../google/register-call.server.ts'
import type { FileStanding, RegisterFiles } from '../google/register-files.server.ts'
import type { RegisterEntry } from '../google/register-row.ts'
import {
  newRowMark,
  type RegisterLayout,
  type RegisterSheet,
} from '../google/register-sheet.server.ts'
import type { SendAdmissionMail } from './admission-mail.server.ts'

/** What recording an admission, or finishing one, came to. */
export type AdmissionOutcome =
  /** The application ended meanwhile: nothing was written. */
  | 'ended'
  /** Somebody has to finish it: the declaration is stored and the row is not written. */
  | 'incomplete'
  /** The account is not connected; what was written before stays. */
  | 'no-account'
  /** Google wrote nothing, so the application waits as before. */
  | 'not-written'
  /** In the sheet, and the applicant was told: the application is deleted. */
  | 'recorded'
  /** Somebody has to finish it, and nobody knows whether the last step was done. */
  | 'unconfirmed'
  /** In the sheet, and the e-mail did not go. */
  | 'unmailed'

export type AdmissionRecorder = {
  /**
   * Finishes an admission whose row is not known to be written, with the day it was begun with.
   * Whatever was done already is not done twice.
   */
  finish(
    request: VerifiedRequest,
    admission: Admission,
    personId: string,
  ): Promise<AdmissionOutcome>
  /** Records the admission of an application nobody began to admit. */
  record(
    request: VerifiedRequest,
    decidedOn: Temporal.PlainDate,
    personId: string,
  ): Promise<AdmissionOutcome>
}

/** The members' sheet and the folder of their declarations, as the app's account. */
export type Register = { files: RegisterFiles; sheet: RegisterSheet }

/** How long one recording may ask Google before the row, all its steps together. */
const TIME_LIMIT_MS = 30_000

/** Where an admission is written to now. */
type Place = { folderId: string; layout: RegisterLayout }

/** What an application gives to the register. */
type Application = {
  entry: Omit<RegisterEntry, 'decidedOn' | 'fileId'>
  scan: { bytes: Uint8Array<ArrayBuffer>; type: ScanType }
}

/** What the attempt noted, by which a repeat finds what is written. */
type Noted = Pick<Admission, 'decidedOn' | 'fileId' | 'rowMark'>

/** One attempt: whose it is and how long it may take. */
type Attempt = { personId: string; request: VerifiedRequest; signal: AbortSignal }

/** What the declaration is called on the shared drive. */
function declarationName(
  { applicationCode, lastName }: Application['entry'],
  type: ScanType,
): string {
  return `${applicationCode} ${lastName}.${SCAN_EXTENSIONS[type]}`
}

/**
 * Records an admission: the declaration on the shared drive, the row in the members' sheet, the
 * e-mail, and only then the application is deleted here. The attempt is noted before Google is
 * asked to write either, with the ID and the mark they are written under, so whatever cuts it short
 * can be finished and makes neither twice (log 0209).
 *
 * One application at a time is the caller's to see to (`createDecisionQueue`).
 */
export function createAdmissionRecorder(dependencies: {
  admissions: AdmissionStore
  memberships: Pick<MembershipStore, 'find' | 'findScan'>
  register: Register
  scanFiles: Pick<ScanFiles, 'read'>
  sendMail: SendAdmissionMail
}): AdmissionRecorder {
  let { admissions, memberships, register, scanFiles, sendMail } = dependencies
  let { files, sheet } = register

  async function readApplication(request: VerifiedRequest): Promise<Application> {
    let { contactEmail, firstName, id, lastName, verifiedAt: sentAt } = request
    let [membership, scan] = await Promise.all([memberships.find(id), memberships.findScan(id)])
    if (membership === null || scan === null) throw new Error('An application lacks its details')
    let bytes = await scanFiles.read(scan.id)
    if (bytes === null) throw new Error('A signed declaration has a row and no file')
    let { address, applicationCode, birthDate, phone } = membership
    let isMinor = isMinorOn(birthDate, Temporal.PlainDate.from(pragueDate(sentAt)))
    return {
      entry: {
        address,
        applicationCode,
        birthDate,
        email: contactEmail,
        firstName,
        isMinor,
        lastName,
        phone,
        sentAt,
      },
      scan: { bytes, type: scan.type },
    }
  }

  /** Whether the account reaches the sheet and the folder, before the attempt is noted. */
  async function findPlace({ request, signal }: Attempt): Promise<RegisterAnswer<Place>> {
    let layout = await sheet.layout(signal)
    if (layout.status !== 'ok') return layout
    let year = Temporal.PlainDate.from(pragueDate(request.verifiedAt)).year
    let folder = await files.yearFolder(year, signal)
    if (folder.status !== 'ok') return folder
    return { status: 'ok', value: { folderId: folder.value, layout: layout.value } }
  }

  /**
   * Writes into the history that a repeat learned nothing. The page goes on telling of the last
   * attempt Google left without an answer, which this one becomes when it got none either.
   */
  async function noteFailedLook(
    { personId, request: { id } }: Attempt,
    { isUnanswered }: Pick<Admission, 'isUnanswered'>,
    status: 'refused' | 'unanswered',
  ): Promise<AdmissionOutcome> {
    let by = { at: now(), personId }
    if (status === 'refused') await admissions.recordFailure(id, 'refused', by)
    else if (isUnanswered) await admissions.noteUnfinished(id, true, by)
    else await admissions.recordFailure(id, 'unconfirmed', by)
    return isUnanswered ? 'unconfirmed' : 'incomplete'
  }

  /**
   * Stores the declaration, which Drive is known not to have under the ID.
   *
   * @returns `null` once it is stored, else what the attempt came to.
   */
  async function storeFile(
    attempt: Attempt,
    {
      fileId,
      fileStoredAt,
      isUnanswered,
    }: Pick<Admission, 'fileId' | 'fileStoredAt' | 'isUnanswered'>,
    { entry, scan }: Application,
    { folderId }: Place,
  ): Promise<AdmissionOutcome | null> {
    let { personId, request, signal } = attempt
    let name = declarationName(entry, scan.type)
    let stored = await files.store({ ...scan, folderId, id: fileId, name }, signal)
    if (stored.status === 'unanswered') {
      await admissions.noteUnfinished(request.id, true, { at: now(), personId })
      return 'unconfirmed'
    }
    let isStored = stored.status === 'ok' && stored.value === 'stored'
    if (stored.status === 'ok' && stored.value === 'taken') {
      /* An upload cut off before may have landed just now; nothing else makes the ID a used one. */
      let found = await files.look(fileId, signal)
      if (found.status === 'no-account') return 'no-account'
      if (found.status !== 'ok')
        return noteFailedLook(attempt, { isUnanswered: true }, found.status)
      isStored = found.value === 'stored'
    }
    if (!isStored) {
      /* A row sent before may still land, so its mark is kept. */
      if (fileStoredAt !== null) return noteFailedLook(attempt, { isUnanswered }, 'refused')
      await admissions.clear(request.id, { at: now(), personId })
      return stored.status === 'no-account' ? 'no-account' : 'not-written'
    }
    await admissions.noteFile(request.id, now())
    return null
  }

  /** The ID a missing declaration is stored under; one Drive had a file under is not used again. */
  async function idToStoreUnder(
    { request, signal }: Attempt,
    { fileId, fileStoredAt }: Admission,
    standing: FileStanding,
  ): Promise<RegisterAnswer<string>> {
    if (standing === 'missing' && fileStoredAt === null) return { status: 'ok', value: fileId }
    let fresh = await files.newId(signal)
    if (fresh.status === 'ok') await admissions.noteNewFile(request.id, fresh.value)
    return fresh
  }

  /**
   * Sees to it that the row, which stands in the sheet, links a declaration Drive has: one that was
   * binned meanwhile is stored anew. A repeat goes on from the ID noted before.
   */
  async function relink(
    attempt: Attempt,
    admission: Admission,
    { entry, scan }: Application,
    { folderId }: Place,
    standing: FileStanding,
  ): Promise<RegisterAnswer<null>> {
    let { request, signal } = attempt
    let { fileId } = admission
    if (standing !== 'stored') {
      let id = await idToStoreUnder(attempt, admission, standing)
      if (id.status !== 'ok') return id
      fileId = id.value
      let name = declarationName(entry, scan.type)
      let stored = await files.store({ ...scan, folderId, id: fileId, name }, signal)
      if (stored.status !== 'ok') return stored
      if (stored.value !== 'stored') return { status: 'refused' }
    }
    /* Somebody may have moved a column while the declaration was on its way. */
    let layout = await sheet.layout(signal)
    if (layout.status !== 'ok') return layout
    let linked = await sheet.linkFile(
      { fileId, layout: layout.value, mark: admission.rowMark },
      signal,
    )
    if (linked.status === 'ok') await admissions.noteFile(request.id, now())
    return linked
  }

  async function writeRow(
    { personId, request, signal }: Attempt,
    { decidedOn, fileId, rowMark }: Noted,
    { entry }: Application,
    { layout }: Place,
  ): Promise<AdmissionOutcome> {
    let row = { entry: { ...entry, decidedOn, fileId }, layout, mark: rowMark }
    let written = await sheet.write(row, signal)
    if (written.status === 'ok') return tell(request, personId)
    let isUnanswered = written.status === 'unanswered'
    await admissions.noteUnfinished(request.id, isUnanswered, { at: now(), personId })
    if (written.status === 'no-account') return 'no-account'
    return isUnanswered ? 'unconfirmed' : 'incomplete'
  }

  /** The row stands in the sheet: what is left is the e-mail, and the application's end with it. */
  async function tell(request: VerifiedRequest, personId: string): Promise<AdmissionOutcome> {
    await admissions.noteRow(request.id, { at: now(), personId })
    return (await sendMail(request)) ? 'recorded' : 'unmailed'
  }

  return {
    async finish(request, admission, personId) {
      let application = await readApplication(request)
      let attempt = { personId, request, signal: AbortSignal.timeout(TIME_LIMIT_MS) }

      let place = await findPlace(attempt)
      if (place.status === 'no-account') return 'no-account'
      if (place.status !== 'ok') return noteFailedLook(attempt, admission, place.status)

      let row = await sheet.hasRow(admission.rowMark, attempt.signal)
      if (row.status === 'no-account') return 'no-account'
      if (row.status !== 'ok') return noteFailedLook(attempt, admission, row.status)
      let file = await files.look(admission.fileId, attempt.signal)
      if (file.status === 'no-account') return 'no-account'
      if (file.status !== 'ok') return noteFailedLook(attempt, admission, file.status)

      if (row.value) {
        /* The row links the ID it was written with, which is noted as stored. */
        if (file.value !== 'stored' || admission.fileStoredAt === null) {
          let linked = await relink(attempt, admission, application, place.value, file.value)
          if (linked.status === 'no-account') return 'no-account'
          if (linked.status !== 'ok') return noteFailedLook(attempt, admission, linked.status)
        }
        return tell(request, personId)
      }
      let noted = admission
      if (file.value !== 'stored') {
        let id = await idToStoreUnder(attempt, admission, file.value)
        if (id.status === 'no-account') return 'no-account'
        if (id.status !== 'ok') return noteFailedLook(attempt, admission, id.status)
        noted = { ...admission, fileId: id.value }
        let ended = await storeFile(attempt, noted, application, place.value)
        if (ended !== null) return ended
      } else if (admission.fileStoredAt === null) {
        await admissions.noteFile(request.id, now())
      }
      return writeRow(attempt, noted, application, place.value)
    },

    async record(request, decidedOn, personId) {
      let application = await readApplication(request)
      let attempt = { personId, request, signal: AbortSignal.timeout(TIME_LIMIT_MS) }

      let place = await findPlace(attempt)
      let fileId = place.status === 'ok' ? await files.newId(attempt.signal) : place
      if (place.status !== 'ok' || fileId.status !== 'ok') {
        if (fileId.status === 'no-account') return 'no-account'
        let failed = place.status === 'ok' ? fileId.status : place.status
        let kind = failed === 'unanswered' ? ('unconfirmed' as const) : ('refused' as const)
        await admissions.recordFailure(request.id, kind, { at: now(), personId })
        return 'not-written'
      }

      let noted = { decidedOn, fileId: fileId.value, rowMark: newRowMark() }
      /* The night's sweep may have deleted the application while Google was asked. */
      if (!(await admissions.begin(request.id, noted, { at: now(), personId }))) return 'ended'
      return (
        (await storeFile(
          attempt,
          { ...noted, fileStoredAt: null, isUnanswered: true },
          application,
          place.value,
        )) ?? (await writeRow(attempt, noted, application, place.value))
      )
    },
  }
}
