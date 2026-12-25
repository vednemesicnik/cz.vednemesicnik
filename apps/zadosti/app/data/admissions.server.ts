import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { optionalInstant, stamp } from '../domain/time.ts'
import { deleteApplication } from './memberships.server.ts'
import {
  membershipAdmissions,
  type MembershipAdmissionsRow,
  requestEvents,
  requests,
} from './schema.generated.ts'

/** An admission to the association somebody began to record, while it is not finished. */
export type Admission = {
  /** When Google was last asked to write. */
  attemptedAt: Temporal.Instant
  /** The day of the general assembly's decision, the first one entered. */
  decidedOn: Temporal.PlainDate
  /** The ID the declaration has on the shared drive, or will have. */
  fileId: string
  /** When Google confirmed the declaration under `fileId`; `null` until then. */
  fileStoredAt: Temporal.Instant | null
  /** Whether Google left the last attempt without an answer, so that nobody knows how it went. */
  isUnanswered: boolean
  /** Who began it. */
  person: string | null
  /** The mark of its row in the members' sheet. */
  rowMark: number
  /** When Google confirmed the row; `null` until then. After that only the e-mail is left. */
  rowWrittenAt: Temporal.Instant | null
  startedAt: Temporal.Instant
}

/** What is left of an admission in the queue (`23a`). */
export type AdmissionStanding = 'incomplete' | 'unconfirmed' | 'unmailed'

/** Who did something with an application, and when. */
type Deed = { at: Temporal.Instant; personId: string }

export type AdmissionStore = {
  /**
   * Notes that Google is about to be asked to write, so one cut short waits to be finished.
   *
   * @returns `false` when the application ended meanwhile.
   */
  begin(
    requestId: string,
    admission: { decidedOn: Temporal.PlainDate; fileId: string; rowMark: number },
    by: Deed,
  ): Promise<boolean>
  /** Takes an admission nothing was written of back, and writes who tried it into the history. */
  clear(requestId: string, by: Deed): Promise<void>
  /**
   * Deletes the application whose admission stands in the sheet, and leaves nothing of it in the
   * file. The declaration's own file is the caller's to remove (`ScanFiles`).
   *
   * @returns `false` when there is none, or its row is not known to be written.
   */
  end(requestId: string): Promise<boolean>
  find(requestId: string): Promise<Admission | null>
  /** Google has the declaration. */
  noteFile(requestId: string, at: Temporal.Instant): Promise<void>
  /** The declaration has to be stored anew, under another ID, which no row links yet. */
  noteNewFile(requestId: string, fileId: string): Promise<void>
  /** Google has the row: the applicant is a member. */
  noteRow(requestId: string, by: Deed): Promise<void>
  /** An attempt ended before the row stood in the sheet. */
  noteUnfinished(requestId: string, isUnanswered: boolean, by: Deed): Promise<void>
  /** Writes into the history that Google wrote nothing or did not answer, and changes nothing. */
  recordFailure(requestId: string, kind: 'refused' | 'unconfirmed', by: Deed): Promise<void>
  /** What is left of every admission that is not finished, by its application. */
  standings(): Promise<Map<string, AdmissionStanding>>
}

function standingOf(row: MembershipAdmissionsRow): AdmissionStanding {
  if (row.row_written_at !== null) return 'unmailed'
  return row.is_unanswered ? 'unconfirmed' : 'incomplete'
}

export function createAdmissionStore(database: Database): AdmissionStore {
  async function change(
    transaction: Database,
    requestId: string,
    values: Partial<MembershipAdmissionsRow>,
  ) {
    await transaction.updateMany(membershipAdmissions, values, { where: { request_id: requestId } })
  }

  /** Writes a line into the history, unless the application ended while Google was asked. */
  async function addEvent(
    transaction: Database,
    requestId: string,
    kind: 'done' | 'refused' | 'unconfirmed',
    { at, personId }: Deed,
  ) {
    if ((await transaction.find(requests, requestId)) === null) return
    await transaction.create(requestEvents, {
      at: stamp(at),
      id: newRowId(),
      kind,
      person_id: personId,
      request_id: requestId,
    })
  }

  /** Runs `work` in one transaction, in the queue of writes. */
  function inTurn<T>(work: (transaction: Database) => Promise<T>): Promise<T> {
    return oneAtATime(database, () => database.transaction(work))
  }

  return {
    begin(requestId, { decidedOn, fileId, rowMark }, { at, personId }) {
      return inTurn(async (transaction) => {
        if ((await transaction.find(requests, requestId)) === null) return false
        await transaction.create(membershipAdmissions, {
          attempted_at: stamp(at),
          decided_on: decidedOn.toString(),
          drive_file_id: fileId,
          id: newRowId(),
          is_unanswered: true,
          person_id: personId,
          request_id: requestId,
          row_mark: rowMark,
          started_at: stamp(at),
        })
        return true
      })
    },

    clear(requestId, by) {
      return inTurn(async (transaction) => {
        await transaction.deleteMany(membershipAdmissions, { where: { request_id: requestId } })
        await addEvent(transaction, requestId, 'refused', by)
      })
    },

    end(requestId) {
      return oneAtATime(database, async () => {
        let isEnded = await database.transaction(async (transaction) => {
          let admission = await transaction.findOne(membershipAdmissions, {
            where: { request_id: requestId },
          })
          if (admission === null || admission.row_written_at === null) return false
          return deleteApplication(transaction, requestId)
        })
        if (isEnded) await eraseDeletedRows(database)
        return isEnded
      })
    },

    async find(requestId) {
      let result = await database.exec(
        sql`SELECT membership_admissions.*, coalesce(people.display_name, people.email) AS person
            FROM membership_admissions JOIN people ON people.id = membership_admissions.person_id
            WHERE membership_admissions.request_id = ${requestId}`,
      )
      let [row] = readTableRows(membershipAdmissions, result)
      if (row === undefined) return null
      return {
        attemptedAt: Temporal.Instant.from(row.attempted_at),
        decidedOn: Temporal.PlainDate.from(row.decided_on),
        fileId: row.drive_file_id,
        fileStoredAt: optionalInstant(row.file_stored_at),
        isUnanswered: row.is_unanswered,
        person: readRow('people', result.rows![0]!).optionalText('person') || null,
        rowMark: row.row_mark,
        rowWrittenAt: optionalInstant(row.row_written_at),
        startedAt: Temporal.Instant.from(row.started_at),
      }
    },

    noteFile(requestId, at) {
      return inTurn((transaction) => change(transaction, requestId, { file_stored_at: stamp(at) }))
    },

    noteNewFile(requestId, fileId) {
      return inTurn((transaction) =>
        change(transaction, requestId, { drive_file_id: fileId, file_stored_at: null }),
      )
    },

    noteRow(requestId, by) {
      return inTurn(async (transaction) => {
        let written = { is_unanswered: false, row_written_at: stamp(by.at) }
        await change(transaction, requestId, written)
        await addEvent(transaction, requestId, 'done', by)
      })
    },

    noteUnfinished(requestId, isUnanswered, by) {
      return inTurn(async (transaction) => {
        let tried = { attempted_at: stamp(by.at), is_unanswered: isUnanswered }
        await change(transaction, requestId, tried)
        await addEvent(transaction, requestId, isUnanswered ? 'unconfirmed' : 'refused', by)
      })
    },

    recordFailure(requestId, kind, by) {
      return inTurn((transaction) => addEvent(transaction, requestId, kind, by))
    },

    async standings() {
      let rows = await database.findMany(membershipAdmissions)
      return new Map(rows.map((row) => [row.request_id, standingOf(row)]))
    },
  }
}
