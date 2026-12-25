import type { Database } from 'remix/data-table'
import { and, isNull, ne, notNull, sql } from 'remix/data-table'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { optionalInstant, stamp } from '../domain/time.ts'
import {
  codes,
  type CodesRow,
  requestOutcomes,
  type RequestOutcomesRow,
  requests,
} from './schema.generated.ts'

/** What the end of every public form asks the database, whatever the kind of the request. */

/** The browser an outcome is kept for, with what `/sent` says beside it. */
export type KeptOutcome = {
  /** What an application for membership is named by; `null` for another kind. */
  applicationCode: string | null
  donationYear: number | null
  source: string | null
  tokenHash: string
}

/** _Čeká_: verified, neither done nor declined. */
export const IS_WAITING = and(
  notNull(requests.verified_at),
  isNull(requests.done_at),
  isNull(requests.declined_at),
)

/** Whether a write broke a `UNIQUE` index. */
export function isUniqueViolation(error: unknown): boolean {
  /* `data-table` wraps SQLite's error, whose own message names the constraint, in its cause. */
  let cause = error instanceof Error ? error.cause : undefined
  return cause instanceof Error && cause.message.startsWith('UNIQUE constraint failed')
}

/** Since when a request of the same kind and scope from the address waits, or `null` for none. */
export async function waitingSince(
  database: Database,
  asked: { contactEmail: string; kind: string; scope: string },
  exceptId?: string,
): Promise<Temporal.Instant | null> {
  let { contactEmail, kind, scope } = asked
  let isAnother = exceptId === undefined ? and() : ne(requests.id, exceptId)
  let row = await database.findOne(requests, {
    where: and({ contact_email: contactEmail, kind, scope }, isAnother, IS_WAITING),
  })
  return optionalInstant(row?.verified_at ?? null)
}

/** The code written last, by `rowid`, which the builder lacks: a CUID says nothing about when. */
export async function newestCode(database: Database, requestId: string): Promise<CodesRow | null> {
  let result = await database.exec(
    sql`SELECT * FROM codes WHERE request_id = ${requestId} ORDER BY rowid DESC LIMIT 1`,
  )
  return readTableRows(codes, result)[0] ?? null
}

/** Keeps what a form ended in for its browser, in the transaction that ends it. */
export async function keepOutcome(
  transaction: Database,
  ended: { contactEmail: string; outcome: 'sent' | 'waiting'; since: Temporal.Instant },
  keepFor: KeptOutcome,
  at: Temporal.Instant,
): Promise<void> {
  let kept: RequestOutcomesRow = {
    application_code: keepFor.applicationCode,
    contact_email: ended.contactEmail,
    created_at: stamp(at),
    donation_year: keepFor.donationYear,
    outcome: ended.outcome,
    since: stamp(ended.since),
    source: keepFor.source,
    token_hash: keepFor.tokenHash,
  }
  /* With nothing to update, the outcome already kept for the token stands. */
  await transaction.query(requestOutcomes).upsert(kept, { update: {} })
}
