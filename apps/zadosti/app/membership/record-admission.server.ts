import type { Admission, AdmissionStore } from '../data/admissions.server.ts'
import type { MembershipStore } from '../data/memberships.server.ts'
import type { VerifiedRequest } from '../data/requests.server.ts'
import type { ScanFiles } from '../data/scan-files.server.ts'
import { isMinorOn } from '../domain/age.ts'
import { SCAN_EXTENSIONS, type ScanType } from '../domain/declaration-scan.ts'
import { now, pragueDate } from '../domain/time.ts'
import type { RegisterAnswer } from '../google/register-call.server.ts'
import type { RegisterFiles } from '../google/register-files.server.ts'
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

/** How long one recording may ask Google, all its steps together; a person waits for it. */
const TIME_LIMIT_MS = 40_000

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

  /** @returns `null` once the declaration is stored, else what the attempt came to. */
  async function storeFile(
    attempt: Attempt,
    { fileId }: Noted,
    { entry, scan }: Application,
    { folderId }: Place,
    isRepeat: boolean,
  ): Promise<AdmissionOutcome | null> {
    let { personId, request, signal } = attempt
    let name = `${entry.applicationCode} ${entry.lastName}.${SCAN_EXTENSIONS[scan.type]}`
    let stored = await files.store({ ...scan, folderId, id: fileId, name }, signal)
    if (stored.status === 'unanswered') {
      await admissions.noteUnfinished(request.id, true, { at: now(), personId })
      return 'unconfirmed'
    }
    if (stored.status !== 'ok') {
      /* An earlier attempt may have stored it all the same. */
      let held: RegisterAnswer<boolean> = isRepeat
        ? await files.has(fileId, signal)
        : { status: 'ok', value: false }
      if (held.status === 'no-account') return 'no-account'
      if (held.status !== 'ok') return noteFailedLook(attempt, { isUnanswered: true }, held.status)
      if (!held.value) {
        await admissions.clear(request.id, { at: now(), personId })
        return stored.status === 'no-account' ? 'no-account' : 'not-written'
      }
    }
    await admissions.noteFile(request.id, now())
    return null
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

      if (admission.fileStoredAt === null) {
        let ended = await storeFile(attempt, admission, application, place.value, true)
        if (ended !== null) return ended
      }
      let found = await sheet.hasRow(admission.rowMark, attempt.signal)
      if (found.status === 'no-account') return 'no-account'
      if (found.status !== 'ok') return noteFailedLook(attempt, admission, found.status)
      if (found.value) return tell(request, personId)
      return writeRow(attempt, admission, application, place.value)
    },

    async record(request, decidedOn, personId) {
      let application = await readApplication(request)
      let attempt = { personId, request, signal: AbortSignal.timeout(TIME_LIMIT_MS) }

      let place = await findPlace(attempt)
      let fileId = place.status === 'ok' ? await files.newId(attempt.signal) : place
      if (place.status !== 'ok' || fileId.status !== 'ok') {
        if (fileId.status === 'no-account') return 'no-account'
        await admissions.recordFailure(request.id, 'refused', { at: now(), personId })
        return 'not-written'
      }

      let noted = { decidedOn, fileId: fileId.value, rowMark: newRowMark() }
      /* The night's sweep may have deleted the application while Google was asked. */
      if (!(await admissions.begin(request.id, noted, { at: now(), personId }))) return 'ended'
      return (
        (await storeFile(attempt, noted, application, place.value, false)) ??
        (await writeRow(attempt, noted, application, place.value))
      )
    },
  }
}
