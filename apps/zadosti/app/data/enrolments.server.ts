import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { ENROLMENT_KIND } from '../domain/request-kinds.ts'
import type { RequestState } from '../domain/request-state.ts'
import type { Acceptance } from '../domain/roster.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { enrolmentDetails, enrolmentRoles, requestEvents } from './schema.generated.ts'

/**
 * What an enrolment to the newsroom holds beside the common fields of `requests.server.ts`. The
 * name, the contact address and what the applicant would like to do are the request's own.
 */
export type Enrolment = {
  /** With the spaces as the applicant typed them. */
  phone: string
}

/** An enrolment as its page and its decision read it (`22b`). */
export type StoredEnrolment = Enrolment & {
  /** What the roster answered to the acceptance; `null` until the enrolment is accepted. */
  acceptance: Acceptance | null
  /**
   * When an acceptance was last sent to Publikace that it may have written. On a waiting enrolment
   * it means that nobody knows whether the person is on the roster (`22k`).
   */
  attemptedAt: Temporal.Instant | null
}

/** A row of the enrolments' queue (`22a`). */
export type ListedEnrolment = {
  contactEmail: string
  id: string
  /** Whether it waits for an acceptance Publikace has not confirmed. */
  isUnconfirmed: boolean
  name: string
  /** The roles chosen at the acceptance, in the roster's order. */
  roles: string[]
  /** Since when it waits, or when it was decided. */
  since: Temporal.Instant
}

export type EnrolmentStore = {
  /** What the enrolment of the request with this id holds, or `null`. */
  find(requestId: string): Promise<StoredEnrolment | null>
  /** The waiting ones with the one waiting longest first, the decided ones with the newest first. */
  listByState(state: Exclude<RequestState, 'unverified'>): Promise<ListedEnrolment[]>
  /**
   * Notes that an acceptance is about to be sent, so one cut short stays unconfirmed. It is not
   * taken back once the enrolment is accepted: only a waiting one reads it.
   *
   * @param at When it is sent, or, once it is known to have written nothing, what `attemptedAt` was
   *   before it.
   */
  noteAttempt(requestId: string, at: Temporal.Instant | null): Promise<void>
  /** Takes the mark of the attempt sent at `attemptedAt` off; one sent since keeps its own. */
  clearAttempt(requestId: string, attemptedAt: Temporal.Instant): Promise<void>
  /** Writes into the history that Publikace did not confirm the acceptance somebody sent. */
  recordUnconfirmed(requestId: string, personId: string, at: Temporal.Instant): Promise<void>
}

/** Writes a new request's enrolment, in the transaction that creates the request. */
export async function createEnrolment(
  transaction: Database,
  requestId: string,
  { phone }: Enrolment,
): Promise<void> {
  await transaction.create(enrolmentDetails, { id: newRowId(), phone, request_id: requestId })
}

/** Writes what the roster answered, in the transaction that marks the request done. */
export async function storeAcceptance(
  transaction: Database,
  requestId: string,
  { name, outcome, roles }: Acceptance,
): Promise<void> {
  await transaction.updateMany(
    enrolmentDetails,
    { outcome, roster_name: name },
    { where: { request_id: requestId } },
  )
  for (let role of roles) {
    await transaction.create(enrolmentRoles, { id: newRowId(), name: role, request_id: requestId })
  }
}

/** Whether the enrolment of the request waits for an acceptance Publikace has not confirmed. */
export async function hasUnconfirmedAttempt(
  transaction: Database,
  requestId: string,
): Promise<boolean> {
  let details = await transaction.findOne(enrolmentDetails, { where: { request_id: requestId } })
  return details !== null && details.attempted_at !== null
}

/* What a decided enrolment's day is, and which one stands first. */
function listQuery(state: Exclude<RequestState, 'unverified'>) {
  switch (state) {
    case 'declined':
      return sql`SELECT requests.*, enrolment_details.attempted_at, requests.declined_at AS since
        FROM requests JOIN enrolment_details ON enrolment_details.request_id = requests.id
        WHERE requests.kind = ${ENROLMENT_KIND.id} AND requests.declined_at IS NOT NULL
          AND requests.done_at IS NULL
        ORDER BY requests.declined_at DESC, requests.rowid DESC`
    case 'done':
      return sql`SELECT requests.*, enrolment_details.attempted_at, requests.done_at AS since
        FROM requests JOIN enrolment_details ON enrolment_details.request_id = requests.id
        WHERE requests.kind = ${ENROLMENT_KIND.id} AND requests.done_at IS NOT NULL
        ORDER BY requests.done_at DESC, requests.rowid DESC`
    case 'waiting':
      return sql`SELECT requests.*, enrolment_details.attempted_at, requests.verified_at AS since
        FROM requests JOIN enrolment_details ON enrolment_details.request_id = requests.id
        WHERE requests.kind = ${ENROLMENT_KIND.id} AND requests.verified_at IS NOT NULL
          AND requests.done_at IS NULL AND requests.declined_at IS NULL
        ORDER BY requests.verified_at, requests.rowid`
  }
}

export function createEnrolmentStore(database: Database): EnrolmentStore {
  /* In SQL, because the builder has no `rowid`, which keeps the roster's order. */
  async function rolesOf(requestId: string): Promise<string[]> {
    let result = await database.exec(
      sql`SELECT * FROM enrolment_roles WHERE request_id = ${requestId} ORDER BY rowid`,
    )
    return readTableRows(enrolmentRoles, result).map(({ name }) => name)
  }

  return {
    async find(requestId) {
      let details = await database.findOne(enrolmentDetails, { where: { request_id: requestId } })
      if (details === null) return null
      let { attempted_at, outcome, phone, roster_name } = details
      return {
        /* The table's `CHECK` gives an outcome its name. */
        acceptance:
          outcome === null
            ? null
            : { name: roster_name!, outcome, roles: await rolesOf(requestId) },
        attemptedAt: optionalInstant(attempted_at),
        phone,
      }
    },

    async listByState(state) {
      let rows = (await database.exec(listQuery(state))).rows ?? []
      let roles =
        state === 'done'
          ? await database.exec(sql`SELECT * FROM enrolment_roles ORDER BY rowid`)
          : {}
      let rolesByRequest = Map.groupBy(
        readTableRows(enrolmentRoles, roles),
        ({ request_id }) => request_id,
      )
      return rows.map((raw) => {
        let row = readRow('requests', raw)
        let id = row.text('id')
        return {
          contactEmail: row.text('contact_email'),
          id,
          isUnconfirmed: state === 'waiting' && row.optionalText('attempted_at') !== null,
          name: `${row.text('first_name')} ${row.text('last_name')}`,
          roles: (rolesByRequest.get(id) ?? []).map(({ name }) => name),
          since: Temporal.Instant.from(row.text('since')),
        }
      })
    },

    noteAttempt(requestId, at) {
      return oneAtATime(database, async () => {
        await database.updateMany(
          enrolmentDetails,
          { attempted_at: at === null ? null : stamp(at) },
          { where: { request_id: requestId } },
        )
      })
    },

    clearAttempt(requestId, attemptedAt) {
      return oneAtATime(database, async () => {
        await database.updateMany(
          enrolmentDetails,
          { attempted_at: null },
          { where: { attempted_at: stamp(attemptedAt), request_id: requestId } },
        )
      })
    },

    recordUnconfirmed(requestId, personId, at) {
      return oneAtATime(database, async () => {
        await database.create(requestEvents, {
          at: stamp(at),
          id: newRowId(),
          kind: 'unconfirmed',
          person_id: personId,
          request_id: requestId,
        })
      })
    },
  }
}
