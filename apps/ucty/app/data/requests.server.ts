import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { CODE_ATTEMPTS, CODE_LIFETIME } from '../domain/code.ts'
import type { RequestKind } from '../domain/request-form.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from './one-at-a-time.server.ts'

/**
 * The applicants' requests and their codes (architecture § Data model). The state of a request
 * comes from its timestamps: a request without `verified_at` is _Neověřená_, which nobody but
 * the browser holding its cookie ever sees.
 */

/** A request whose code was not entered yet, as the code step and _Opravit údaje_ read it. */
export type UnverifiedRequest = {
  contactEmail: string
  firstName: string
  id: number
  kind: RequestKind
  lastName: string
  message: string
  /** The `from` key it came with, already matched against `ENTRY_SOURCES`. */
  source: string | null
}

/** The newest code of a request, the only one that counts (`10b`). */
export type CurrentCode = {
  attempts: number
  codeHash: string
  expiresAt: Temporal.Instant
  id: number
  /** When the mail service took its e-mail; `null` when it did not. */
  sentAt: Temporal.Instant | null
}

export type NewUnverifiedRequest = {
  codeHash: string
  contactEmail: string
  firstName: string
  kind: RequestKind
  lastName: string
  message: string
  /** The browser's earlier unverified request, which this one replaces. */
  replacesTokenHash: string | null
  source: string | null
  tokenHash: string
}

export type Verification =
  | { outcome: 'sent' }
  /** A request from the address was already waiting: this one is gone, that one stays. */
  | { outcome: 'waiting'; since: Temporal.Instant }
  /** The request is no longer there: the sweep took it before the code came. */
  | { outcome: 'gone' }
  /** A newer code was asked for while this one was entered: only the newest counts. */
  | { outcome: 'stale' }

export type RequestStore = {
  /** Adds a newer code for a request; the older ones stop counting. Answers its id. */
  addCode(requestId: number, codeHash: string, at: Temporal.Instant): Promise<number>
  /**
   * Stores an unverified request and its first code in one transaction, deleting the unverified
   * request the same browser held before. Answers the ids of the request and the code.
   */
  createUnverified(
    request: NewUnverifiedRequest,
    at: Temporal.Instant,
  ): Promise<{ codeId: number; requestId: number }>
  currentCode(requestId: number): Promise<CurrentCode | null>
  /** The unverified request a cookie's token is bound to, or `null`. */
  findUnverified(tokenHash: string): Promise<UnverifiedRequest | null>
  markSent(codeId: number, at: Temporal.Instant): Promise<void>
  /**
   * Takes one of the code's attempts before the typed code is compared, in one statement, so
   * codes sent at once cannot share an attempt. Answers the attempts used with this one, or null
   * when the code has none left, has expired or is no longer the request's newest.
   */
  takeAttempt(codeId: number, at: Temporal.Instant): Promise<number | null>
  /** Deletes requests not verified before `before`, and their codes. Answers how many went. */
  sweepUnverified(before: Temporal.Instant): Promise<number>
  /**
   * The right code was entered. Unless a request from the same address is already waiting, this
   * one waits from now on with its proposed address; if one is, this one is deleted (`10d`).
   */
  verify(
    request: { contactEmail: string; id: number },
    codeId: number,
    proposedAddress: string | null,
    at: Temporal.Instant,
  ): Promise<Verification>
}

/** Whether the code can still be entered: not expired and with attempts left. */
export function isCodeUsable(code: CurrentCode, at: Temporal.Instant): boolean {
  return code.attempts < CODE_ATTEMPTS && Temporal.Instant.compare(at, code.expiresAt) < 0
}

type Row = Record<string, unknown>

function instantOf(value: unknown): Temporal.Instant | null {
  return typeof value === 'string' && value !== '' ? Temporal.Instant.from(value) : null
}

/* `data-table` wraps SQLite's error, whose own message names the constraint, in its cause. */
function isUniqueViolation(error: unknown): boolean {
  let cause = error instanceof Error ? error.cause : undefined
  return cause instanceof Error && cause.message.startsWith('UNIQUE constraint failed')
}

function idOf(rows: Row[] | undefined): number {
  return Number(rows?.[0]?.['id'])
}

export function createRequestStore(database: Database): RequestStore {
  async function waitingSince(
    contactEmail: string,
    exceptId: number,
  ): Promise<Temporal.Instant | null> {
    let result = await database.exec(
      sql`SELECT verified_at FROM requests
          WHERE contact_email = ${contactEmail} AND id <> ${exceptId}
            AND verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL
          LIMIT 1`,
    )
    return instantOf(result.rows?.[0]?.['verified_at'])
  }

  async function isNewest(requestId: number, codeId: number): Promise<boolean> {
    let result = await database.exec(
      sql`SELECT max(id) AS id FROM codes WHERE request_id = ${requestId}`,
    )
    return idOf(result.rows) === codeId
  }

  return {
    addCode(requestId, codeHash, at) {
      return oneAtATime(async () => {
        let result = await database.exec(
          sql`INSERT INTO codes (request_id, code_hash, created_at, expires_at)
              VALUES (${requestId}, ${codeHash}, ${stamp(at)}, ${stamp(at.add(CODE_LIFETIME))})
              RETURNING id`,
        )
        return idOf(result.rows)
      })
    },

    createUnverified(request, at) {
      return oneAtATime(() =>
        database.transaction(async (transaction) => {
          if (request.replacesTokenHash !== null) {
            await transaction.exec(
              sql`DELETE FROM requests
                WHERE form_token_hash = ${request.replacesTokenHash} AND verified_at IS NULL`,
            )
          }
          let inserted = await transaction.exec(
            sql`INSERT INTO requests
                (first_name, last_name, contact_email, kind, message, source, form_token_hash,
                 created_at)
              VALUES (${request.firstName}, ${request.lastName}, ${request.contactEmail},
                ${request.kind}, ${request.message === '' ? null : request.message},
                ${request.source}, ${request.tokenHash}, ${stamp(at)})
              RETURNING id`,
          )
          let requestId = idOf(inserted.rows)
          let code = await transaction.exec(
            sql`INSERT INTO codes (request_id, code_hash, created_at, expires_at)
              VALUES (${requestId}, ${request.codeHash}, ${stamp(at)},
                ${stamp(at.add(CODE_LIFETIME))})
              RETURNING id`,
          )
          return { codeId: idOf(code.rows), requestId }
        }),
      )
    },

    async currentCode(requestId) {
      let result = await database.exec(
        sql`SELECT id, code_hash, expires_at, sent_at, attempts FROM codes
            WHERE request_id = ${requestId} ORDER BY id DESC LIMIT 1`,
      )
      let row = result.rows?.[0]
      if (row === undefined) return null
      return {
        attempts: Number(row['attempts']),
        codeHash: String(row['code_hash']),
        expiresAt: Temporal.Instant.from(String(row['expires_at'])),
        id: Number(row['id']),
        sentAt: instantOf(row['sent_at']),
      }
    },

    async findUnverified(tokenHash) {
      let result = await database.exec(
        sql`SELECT id, first_name, last_name, contact_email, kind, message, source FROM requests
            WHERE form_token_hash = ${tokenHash} AND verified_at IS NULL LIMIT 1`,
      )
      let row = result.rows?.[0]
      if (row === undefined) return null
      return {
        contactEmail: String(row['contact_email']),
        firstName: String(row['first_name']),
        id: Number(row['id']),
        kind: row['kind'] === 'editor_in_chief' ? 'editor_in_chief' : 'member',
        lastName: String(row['last_name']),
        message: typeof row['message'] === 'string' ? row['message'] : '',
        source: typeof row['source'] === 'string' ? row['source'] : null,
      }
    },

    markSent(codeId, at) {
      return oneAtATime(async () => {
        await database.exec(sql`UPDATE codes SET sent_at = ${stamp(at)} WHERE id = ${codeId}`)
      })
    },

    takeAttempt(codeId, at) {
      return oneAtATime(async () => {
        let result = await database.exec(
          sql`UPDATE codes SET attempts = attempts + 1
                WHERE id = ${codeId} AND attempts < ${CODE_ATTEMPTS} AND expires_at > ${stamp(at)}
                  AND id = (SELECT max(id) FROM codes AS newest
                            WHERE newest.request_id = codes.request_id)
                RETURNING attempts`,
        )
        let row = result.rows?.[0]
        return row === undefined ? null : Number(row['attempts'])
      })
    },

    sweepUnverified(before) {
      return oneAtATime(async () => {
        let result = await database.exec(
          sql`DELETE FROM requests WHERE verified_at IS NULL AND created_at < ${stamp(before)}`,
        )
        return result.affectedRows ?? 0
      })
    },

    /* In the queue as a whole, so two codes for one address entered at once are read one after
       the other: the second sees the first waiting. */
    verify(request, codeId, proposedAddress, at) {
      return oneAtATime(() => verifyNow(request, codeId, proposedAddress, at))
    },
  }

  async function verifyNow(
    request: { contactEmail: string; id: number },
    codeId: number,
    proposedAddress: string | null,
    at: Temporal.Instant,
  ): Promise<Verification> {
    /* Read again in the queue: a second submit of the same code finds its request verified by
       the first and must leave it standing. */
    let current = await database.exec(
      sql`SELECT verified_at FROM requests WHERE id = ${request.id}`,
    )
    let row = current.rows?.[0]
    if (row !== undefined && instantOf(row['verified_at']) !== null) return { outcome: 'sent' }

    let since = await waitingSince(request.contactEmail, request.id)
    if (since === null && row === undefined) return { outcome: 'gone' }
    if (row !== undefined && !(await isNewest(request.id, codeId))) return { outcome: 'stale' }
    if (since === null) {
      try {
        await database.transaction(async (transaction) => {
          await transaction.exec(
            sql`UPDATE requests
                  SET verified_at = ${stamp(at)}, proposed_address = ${proposedAddress},
                      form_token_hash = NULL
                  WHERE id = ${request.id} AND verified_at IS NULL`,
          )
          await transaction.exec(sql`UPDATE codes SET used_at = ${stamp(at)} WHERE id = ${codeId}`)
        })
        return { outcome: 'sent' }
      } catch (error) {
        /* The queue keeps two verifications apart; the index of waiting requests is the last word
           should anything else ever write one: the loser is the second request `10d` describes. */
        if (!isUniqueViolation(error)) throw error
        since = await waitingSince(request.contactEmail, request.id)
        if (since === null) throw error
      }
    }
    await database.exec(sql`DELETE FROM requests WHERE id = ${request.id}`)
    return { outcome: 'waiting', since }
  }
}
