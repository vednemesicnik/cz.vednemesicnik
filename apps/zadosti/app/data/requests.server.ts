import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { CODE_ATTEMPTS, CODE_LIFETIME } from '../domain/code.ts'
import { normalizeEmail } from '../domain/email.ts'
import type { AccountRole } from '../domain/request-form.ts'
import { ACCOUNT_KIND } from '../domain/request-kinds.ts'
import { type DecidedState, requestStateOf, type RequestState } from '../domain/request-state.ts'
import { stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The applicants' requests and their codes (architecture § Data model). The state of a request
 * comes from its timestamps: a request without `verified_at` is _Neověřená_, which nobody but
 * the browser holding its cookie ever sees. Every request has a kind (`app/domain/request-kinds.ts`),
 * and every list, count and summary reads one kind at a time.
 */

/** A request whose code was not entered yet, as the code step and _Opravit údaje_ read it. */
export type UnverifiedRequest = {
  contactEmail: string
  firstName: string
  id: string
  kind: string
  lastName: string
  message: string
  /** What the account is for; the form only asks for accounts. */
  role: AccountRole
  /** The `from` key it came with, one `app/domain/entry-sources.ts` names. */
  source: string | null
}

/** The newest code of a request, the only one that counts (`10b`). */
export type CurrentCode = {
  attempts: number
  codeHash: string
  expiresAt: Temporal.Instant
  id: string
  /** When the mail service refused its e-mail or did not answer; `null` until then. */
  sendFailedAt: Temporal.Instant | null
  /** When the mail service took its e-mail; `null` until then. */
  sentAt: Temporal.Instant | null
}

export type NewUnverifiedRequest = {
  codeHash: string
  contactEmail: string
  firstName: string
  /** The hash of the form's one-time key, `null` for a form sent without one. */
  formKeyHash: string | null
  lastName: string
  message: string
  /** The browser's earlier unverified request, which this one replaces. */
  replacesTokenHash: string | null
  /** What the account is for: the form stores an account request. */
  role: AccountRole
  source: string | null
  tokenHash: string
}

/**
 * What `/sent` says after the right code (`10c`, `10d`), kept for the browser whose answer was
 * lost on the way: its cookie still carries the token the code step had.
 */
export type RequestOutcome = {
  email: string
  outcome: 'sent' | 'waiting'
  /** When the request that waits started waiting. */
  since: Temporal.Instant
  source: string | null
}

/** How long an outcome is kept, as long as the cookie keeps it once the answer arrives. */
export const OUTCOME_KEPT_FOR = Temporal.Duration.from({ hours: 1 })

export type Verification =
  /**
   * The request waits since `verifiedAt`. `isNew` is false when the same code was sent twice and
   * the first submit had already verified it: only the first one is news to anybody.
   */
  | { isNew: boolean; outcome: 'sent'; verifiedAt: Temporal.Instant }
  /** A request from the address was already waiting: this one is gone, that one stays. */
  | { outcome: 'waiting'; since: Temporal.Instant }
  /** The request is no longer there: the sweep took it before the code came. */
  | { outcome: 'gone' }
  /** A newer code was asked for while this one was entered: only the newest counts. */
  | { outcome: 'stale' }

/**
 * What an administrator decides about a waiting request (`20d`, `20e`). Marking done carries no
 * address: the app does not know the one created in the Admin console (#1222).
 */
export type DecisionInput = { kind: 'done' } | { kind: 'declined'; reason: string }

/**
 * How a request ended (`20n`, `20o`): what the applicant was told, by whom and when, and when
 * the mail service took the e-mail saying so (`null` until it did, `20p`).
 */
export type Decision = DecisionInput & {
  at: Temporal.Instant
  by: string | null
  mailedAt: Temporal.Instant | null
}

/** A request whose code was entered, as the administrators' pages read it (`20b`, `20c`). */
export type VerifiedRequest = {
  contactEmail: string
  /** `null` while the request waits. */
  decision: Decision | null
  firstName: string
  id: string
  kind: string
  lastName: string
  /** Empty when the applicant wrote none. */
  message: string
  /** `null` when the name gives none (`proposeAddress`). */
  proposedAddress: string | null
  /** What the account is for; `null` for a request of another kind. */
  role: AccountRole | null
  /**
   * SQLite's number of the row, never shown: the decision e-mail's key names the request by it
   * (`decision-email.server.ts`).
   */
  rowid: number
  /** The `from` key it came with, one `app/domain/entry-sources.ts` named when it came. */
  source: string | null
  state: Exclude<RequestState, 'unverified'>
  verifiedAt: Temporal.Instant
}

/** A row of the requests' list (`20b`). */
export type ListedRequest = Pick<
  VerifiedRequest,
  'contactEmail' | 'firstName' | 'id' | 'kind' | 'lastName' | 'role' | 'verifiedAt'
>

/** Which e-mail failed: the administrator's notice, or the applicant's after a decision. */
export type FailedMail = 'declined' | 'done' | 'notice'

/** One line of a request's history, newest first (`20l`). */
export type RequestEvent =
  | {
      administrator: string | null
      at: Temporal.Instant
      id: string
      kind: 'corrected' | DecidedState
    }
  | { at: Temporal.Instant; id: string; kind: 'mail_failed'; mail: FailedMail }

export type NameCorrection =
  | { outcome: 'corrected' }
  /** The name was saved as it already stood: nothing is written. */
  | { outcome: 'unchanged' }
  /** The request was done or declined in the meantime: the name stays. */
  | { outcome: 'decided' }
  /** No verified request has the id. */
  | { outcome: 'gone' }

export type DecisionRecord =
  | { outcome: 'recorded' }
  /** Another window decided first: nothing is written (`20d`, `20e`). */
  | { outcome: 'decided' }
  /** No verified request has the id. */
  | { outcome: 'gone' }

export type RequestStore = {
  /** Adds a newer code for a request; the older ones stop counting. Answers its id. */
  addCode(requestId: string, codeHash: string, at: Temporal.Instant): Promise<string>
  /**
   * Stores an unverified request and its first code in one transaction, deleting the unverified
   * request the same browser held before. Answers the ids of the request and the code, or `null`
   * when a request with the same form key was stored first, by a send of the same form.
   */
  createUnverified(
    request: NewUnverifiedRequest,
    at: Temporal.Instant,
  ): Promise<{ codeId: string; requestId: string } | null>
  /**
   * Corrects an applicant's typo in the name while the request waits, with its proposed address
   * computed again, and writes who did it into the history, in one transaction.
   */
  correctName(
    id: string,
    name: { firstName: string; lastName: string; proposedAddress: string | null },
    personId: string,
    at: Temporal.Instant,
  ): Promise<NameCorrection>
  /** How many verified requests of a kind are in each state, for the filter. */
  countByState(kind: string): Promise<Record<Exclude<RequestState, 'unverified'>, number>>
  currentCode(requestId: string): Promise<CurrentCode | null>
  /**
   * Marks a waiting request done, or declined with the reason, and writes who did it into the
   * history, in one transaction. A decision is never changed.
   */
  decide(
    id: string,
    decision: DecisionInput,
    personId: string,
    at: Temporal.Instant,
  ): Promise<DecisionRecord>
  /** The request with this id once its code was entered, or `null`. */
  findVerified(id: string): Promise<VerifiedRequest | null>
  /** What the code step ended in for a cookie's token, while it is kept, or `null`. */
  findOutcome(tokenHash: string, at: Temporal.Instant): Promise<RequestOutcome | null>
  /** The unverified request a cookie's token is bound to, or `null`. */
  findUnverified(tokenHash: string): Promise<UnverifiedRequest | null>
  /** What happened to a request after its code, newest first; the verification is not in it. */
  history(id: string): Promise<RequestEvent[]>
  /** The requests of a kind in a state, the one waiting longest first (`20b`). */
  listByState(kind: string, state: Exclude<RequestState, 'unverified'>): Promise<ListedRequest[]>
  /** The mail service took the e-mail about the decision; the first time is the one kept. */
  markDecisionMailed(id: string, at: Temporal.Instant): Promise<void>
  /** The mail service refused the code's e-mail or did not answer. */
  markSendFailed(codeId: string, at: Temporal.Instant): Promise<void>
  markSent(codeId: string, at: Temporal.Instant): Promise<void>
  /** Writes into the history that an e-mail about the request did not go. */
  recordMailFailed(id: string, mail: FailedMail, at: Temporal.Instant): Promise<void>
  /**
   * The same form sent again (`10g`): binds the unverified request its first send created to a
   * new cookie token, since only the old token's hash is stored, and answers it; `null` when the
   * key created none, or its request was verified or swept meanwhile.
   */
  resumeByFormKey(formKeyHash: string, tokenHash: string): Promise<UnverifiedRequest | null>
  /**
   * Takes one of the code's attempts before the typed code is compared, in one statement, so
   * codes sent at once cannot share an attempt. Answers the attempts used with this one, or null
   * when the code has none left, has expired or is no longer the request's newest.
   */
  takeAttempt(codeId: string, at: Temporal.Instant): Promise<number | null>
  /** Deletes requests decided before `before`, with their history. Answers how many went. */
  sweepDecided(before: Temporal.Instant): Promise<number>
  /** Deletes the outcomes kept since before `before`. Answers how many went. */
  sweepOutcomes(before: Temporal.Instant): Promise<number>
  /** Deletes requests not verified before `before`, and their codes. Answers how many went. */
  sweepUnverified(before: Temporal.Instant): Promise<number>
  /**
   * The right code was entered. Unless a request of the same kind from the same address is
   * already waiting, this one waits from now on with its proposed address; if one is, this one is
   * deleted (`10d`).
   *
   * @param keepFor The browser that entered it: what it ended in is kept for its token, in the
   *   same transaction, so a send whose answer was lost finds `10c` or `10d` (`10g`).
   */
  verify(
    request: { contactEmail: string; id: string; kind: string },
    codeId: string,
    proposedAddress: string | null,
    at: Temporal.Instant,
    keepFor?: { source: string | null; tokenHash: string },
  ): Promise<Verification>
  /**
   * When the request of a kind from this address started waiting, or `null` when none is
   * _Čeká_: never asked, not verified, done and declined alike (the status API, `30b`).
   *
   * @param contactEmail The address in any case; it is compared lower-cased, as it is stored.
   * @returns The instant its code was entered, or `null`.
   */
  waitingSince(contactEmail: string, kind: string): Promise<Temporal.Instant | null>
  /** How many requests of each kind are _Čeká_, for the panel; a kind with none is left out. */
  waitingCounts(): Promise<Map<string, number>>
  /**
   * How many requests of a kind are _Čeká_, and when the one waiting longest started to wait, or
   * `null` with none waiting: what Portál's card shows, with no name or address.
   */
  waitingSummary(kind: string): Promise<{ count: number; oldestAt: Temporal.Instant | null }>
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

/* The same form key twice: a send that repeated its form while the first one was being stored. */
function isFormKeyTaken(error: unknown): boolean {
  let cause = error instanceof Error ? error.cause : undefined
  return (
    isUniqueViolation(error) && cause instanceof Error && cause.message.includes('form_key_hash')
  )
}

/* `account_role` is set on an account request only (the migration's `CHECK`). */
function roleOf(value: unknown): AccountRole | null {
  return value === 'editor_in_chief' || value === 'member' ? value : null
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

/* A row of `id, kind, first_name, last_name, contact_email, account_role, message, source`. */
function unverifiedOf(row: Row | undefined): UnverifiedRequest | null {
  if (row === undefined) return null
  return {
    contactEmail: String(row['contact_email']),
    firstName: String(row['first_name']),
    id: String(row['id']),
    kind: String(row['kind']),
    lastName: String(row['last_name']),
    message: typeof row['message'] === 'string' ? row['message'] : '',
    role: roleOf(row['account_role']) ?? 'member',
    source: typeof row['source'] === 'string' ? row['source'] : null,
  }
}

/*
 * The ordering column of each state: the one waiting longest, or decided longest ago, first, and
 * of two at the same moment the one written first.
 */
function listQuery(kind: string, state: Exclude<RequestState, 'unverified'>) {
  switch (state) {
    case 'declined':
      return sql`SELECT id, kind, first_name, last_name, contact_email, account_role, verified_at
        FROM requests
        WHERE kind = ${kind} AND verified_at IS NOT NULL AND declined_at IS NOT NULL
          AND done_at IS NULL
        ORDER BY declined_at, rowid`
    case 'done':
      return sql`SELECT id, kind, first_name, last_name, contact_email, account_role, verified_at
        FROM requests
        WHERE kind = ${kind} AND verified_at IS NOT NULL AND done_at IS NOT NULL
        ORDER BY done_at, rowid`
    case 'waiting':
      return sql`SELECT id, kind, first_name, last_name, contact_email, account_role, verified_at
        FROM requests
        WHERE kind = ${kind} AND verified_at IS NOT NULL AND done_at IS NULL
          AND declined_at IS NULL
        ORDER BY verified_at, rowid`
  }
}

const FAILED_MAILS: readonly FailedMail[] = ['declined', 'done', 'notice']

export function createRequestStore(database: Database): RequestStore {
  async function waitingSince(
    contactEmail: string,
    kind: string,
    exceptId?: string,
  ): Promise<Temporal.Instant | null> {
    let result = await database.exec(
      sql`SELECT verified_at FROM requests
          WHERE kind = ${kind} AND contact_email = ${contactEmail}
            AND id IS NOT ${exceptId ?? null}
            AND verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL
          LIMIT 1`,
    )
    return instantOf(result.rows?.[0]?.['verified_at'])
  }

  /* The newest code is the one written last, by `rowid`: a CUID says nothing about when. */
  async function isNewest(requestId: string, codeId: string): Promise<boolean> {
    let result = await database.exec(
      sql`SELECT id FROM codes WHERE request_id = ${requestId} ORDER BY rowid DESC LIMIT 1`,
    )
    return result.rows?.[0]?.['id'] === codeId
  }

  return {
    addCode(requestId, codeHash, at) {
      return oneAtATime(database, async () => {
        let id = newRowId()
        await database.exec(
          sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
              VALUES (${id}, ${requestId}, ${codeHash}, ${stamp(at)},
                ${stamp(at.add(CODE_LIFETIME))})`,
        )
        return id
      })
    },

    createUnverified(request, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (request.replacesTokenHash !== null) {
            await transaction.exec(
              sql`DELETE FROM requests
                WHERE form_token_hash = ${request.replacesTokenHash} AND verified_at IS NULL`,
            )
          }
          let requestId = newRowId()
          await transaction.exec(
            sql`INSERT INTO requests
                (id, kind, first_name, last_name, contact_email, account_role, message, source,
                 form_token_hash, form_key_hash, created_at)
              VALUES (${requestId}, ${ACCOUNT_KIND.id}, ${request.firstName}, ${request.lastName},
                ${request.contactEmail}, ${request.role},
                ${request.message === '' ? null : request.message}, ${request.source},
                ${request.tokenHash}, ${request.formKeyHash}, ${stamp(at)})`,
          )
          let codeId = newRowId()
          await transaction.exec(
            sql`INSERT INTO codes (id, request_id, code_hash, created_at, expires_at)
              VALUES (${codeId}, ${requestId}, ${request.codeHash}, ${stamp(at)},
                ${stamp(at.add(CODE_LIFETIME))})`,
          )
          return { codeId, requestId }
        }),
      ).catch((error: unknown) => {
        if (isFormKeyTaken(error)) return null
        throw error
      })
    },

    correctName(id, name, personId, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<NameCorrection> => {
          let result = await transaction.exec(
            sql`SELECT first_name, last_name, verified_at, done_at, declined_at FROM requests
                WHERE id = ${id}`,
          )
          let row = result.rows?.[0]
          if (row === undefined || instantOf(row['verified_at']) === null) {
            return { outcome: 'gone' }
          }
          if (instantOf(row['done_at']) !== null || instantOf(row['declined_at']) !== null) {
            return { outcome: 'decided' }
          }
          if (row['first_name'] === name.firstName && row['last_name'] === name.lastName) {
            return { outcome: 'unchanged' }
          }
          await transaction.exec(
            sql`UPDATE requests
                SET first_name = ${name.firstName}, last_name = ${name.lastName},
                    proposed_address = ${name.proposedAddress}
                WHERE id = ${id}`,
          )
          await transaction.exec(
            sql`INSERT INTO request_events (id, request_id, kind, person_id, at)
                VALUES (${newRowId()}, ${id}, 'corrected', ${personId}, ${stamp(at)})`,
          )
          return { outcome: 'corrected' }
        }),
      )
    },

    async countByState(kind) {
      let result = await database.exec(
        sql`SELECT
              count(*) FILTER (WHERE done_at IS NULL AND declined_at IS NULL) AS waiting,
              count(done_at) AS done,
              count(*) FILTER (WHERE declined_at IS NOT NULL AND done_at IS NULL) AS declined
            FROM requests WHERE kind = ${kind} AND verified_at IS NOT NULL`,
      )
      let row = result.rows?.[0] ?? {}
      return {
        declined: Number(row['declined'] ?? 0),
        done: Number(row['done'] ?? 0),
        waiting: Number(row['waiting'] ?? 0),
      }
    },

    async currentCode(requestId) {
      let result = await database.exec(
        sql`SELECT id, code_hash, expires_at, sent_at, send_failed_at, attempts FROM codes
            WHERE request_id = ${requestId} ORDER BY rowid DESC LIMIT 1`,
      )
      let row = result.rows?.[0]
      if (row === undefined) return null
      return {
        attempts: Number(row['attempts']),
        codeHash: String(row['code_hash']),
        expiresAt: Temporal.Instant.from(String(row['expires_at'])),
        id: String(row['id']),
        sendFailedAt: instantOf(row['send_failed_at']),
        sentAt: instantOf(row['sent_at']),
      }
    },

    async findVerified(id) {
      let result = await database.exec(
        sql`SELECT requests.id, requests.rowid, kind, first_name, last_name, contact_email,
              account_role, message, source, proposed_address, verified_at, done_at, declined_at,
              decline_reason, decision_mailed_at,
              coalesce(people.display_name, people.email) AS decided_by
            FROM requests LEFT JOIN people ON people.id = requests.decided_by
            WHERE requests.id = ${id} AND verified_at IS NOT NULL`,
      )
      let row = result.rows?.[0]
      if (row === undefined) return null
      let verifiedAt = Temporal.Instant.from(String(row['verified_at']))
      let doneAt = instantOf(row['done_at'])
      let declinedAt = instantOf(row['declined_at'])
      let state = requestStateOf({ declinedAt, doneAt, verifiedAt })
      let decided = {
        by: textOrNull(row['decided_by']),
        mailedAt: instantOf(row['decision_mailed_at']),
      }
      let decision: Decision | null =
        doneAt !== null
          ? { ...decided, at: doneAt, kind: 'done' }
          : declinedAt !== null
            ? {
                ...decided,
                at: declinedAt,
                kind: 'declined',
                reason: textOrNull(row['decline_reason']) ?? '',
              }
            : null
      return {
        contactEmail: String(row['contact_email']),
        decision,
        firstName: String(row['first_name']),
        id: String(row['id']),
        kind: String(row['kind']),
        lastName: String(row['last_name']),
        message: textOrNull(row['message']) ?? '',
        proposedAddress: textOrNull(row['proposed_address']),
        role: roleOf(row['account_role']),
        rowid: Number(row['rowid']),
        source: textOrNull(row['source']),
        state: state === 'unverified' ? 'waiting' : state,
        verifiedAt,
      }
    },

    decide(id, decision, personId, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<DecisionRecord> => {
          let result = await transaction.exec(
            decision.kind === 'done'
              ? sql`UPDATE requests
                  SET done_at = ${stamp(at)}, decided_by = ${personId}
                  WHERE id = ${id} AND verified_at IS NOT NULL
                    AND done_at IS NULL AND declined_at IS NULL`
              : sql`UPDATE requests
                  SET declined_at = ${stamp(at)}, decline_reason = ${decision.reason},
                      decided_by = ${personId}
                  WHERE id = ${id} AND verified_at IS NOT NULL
                    AND done_at IS NULL AND declined_at IS NULL`,
          )
          if ((result.affectedRows ?? 0) === 0) {
            let existing = await transaction.exec(
              sql`SELECT id FROM requests WHERE id = ${id} AND verified_at IS NOT NULL`,
            )
            return existing.rows?.[0] === undefined ? { outcome: 'gone' } : { outcome: 'decided' }
          }
          await transaction.exec(
            sql`INSERT INTO request_events (id, request_id, kind, person_id, at)
                VALUES (${newRowId()}, ${id}, ${decision.kind}, ${personId}, ${stamp(at)})`,
          )
          return { outcome: 'recorded' }
        }),
      )
    },

    async findOutcome(tokenHash, at) {
      let result = await database.exec(
        sql`SELECT contact_email, outcome, since, source FROM request_outcomes
            WHERE token_hash = ${tokenHash}
              AND created_at >= ${stamp(at.subtract(OUTCOME_KEPT_FOR))}`,
      )
      let row = result.rows?.[0]
      if (row === undefined) return null
      return {
        email: String(row['contact_email']),
        outcome: row['outcome'] === 'waiting' ? 'waiting' : 'sent',
        since: Temporal.Instant.from(String(row['since'])),
        source: textOrNull(row['source']),
      }
    },

    async findUnverified(tokenHash) {
      let result = await database.exec(
        sql`SELECT id, kind, first_name, last_name, contact_email, account_role, message, source
            FROM requests
            WHERE form_token_hash = ${tokenHash} AND verified_at IS NULL LIMIT 1`,
      )
      return unverifiedOf(result.rows?.[0])
    },

    async history(id) {
      let result = await database.exec(
        sql`SELECT request_events.id, request_events.kind, request_events.mail, request_events.at,
              coalesce(people.display_name, people.email) AS administrator
            FROM request_events LEFT JOIN people ON people.id = request_events.person_id
            WHERE request_id = ${id} ORDER BY request_events.at DESC, request_events.rowid DESC`,
      )
      return (result.rows ?? []).flatMap((row): RequestEvent[] => {
        let at = Temporal.Instant.from(String(row['at']))
        let id = String(row['id'])
        let kind = row['kind']
        if (kind === 'mail_failed') {
          let mail = FAILED_MAILS.find((each) => each === row['mail'])
          return mail === undefined ? [] : [{ at, id, kind, mail }]
        }
        if (kind === 'corrected' || kind === 'done' || kind === 'declined') {
          return [{ administrator: textOrNull(row['administrator']), at, id, kind }]
        }
        return []
      })
    },

    async listByState(kind, state) {
      let result = await database.exec(listQuery(kind, state))
      return (result.rows ?? []).map((row) => ({
        contactEmail: String(row['contact_email']),
        firstName: String(row['first_name']),
        id: String(row['id']),
        kind: String(row['kind']),
        lastName: String(row['last_name']),
        role: roleOf(row['account_role']),
        verifiedAt: Temporal.Instant.from(String(row['verified_at'])),
      }))
    },

    markDecisionMailed(id, at) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`UPDATE requests SET decision_mailed_at = ${stamp(at)}
              WHERE id = ${id} AND decision_mailed_at IS NULL
                AND (done_at IS NOT NULL OR declined_at IS NOT NULL)`,
        )
      })
    },

    markSendFailed(codeId, at) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`UPDATE codes SET send_failed_at = ${stamp(at)} WHERE id = ${codeId}`,
        )
      })
    },

    markSent(codeId, at) {
      return oneAtATime(database, async () => {
        await database.exec(sql`UPDATE codes SET sent_at = ${stamp(at)} WHERE id = ${codeId}`)
      })
    },

    recordMailFailed(id, mail, at) {
      return oneAtATime(database, async () => {
        await database.exec(
          sql`INSERT INTO request_events (id, request_id, kind, mail, at)
              VALUES (${newRowId()}, ${id}, 'mail_failed', ${mail}, ${stamp(at)})`,
        )
      })
    },

    resumeByFormKey(formKeyHash, tokenHash) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`UPDATE requests SET form_token_hash = ${tokenHash}
              WHERE form_key_hash = ${formKeyHash} AND verified_at IS NULL
              RETURNING id, kind, first_name, last_name, contact_email, account_role, message,
                source`,
        )
        return unverifiedOf(result.rows?.[0])
      })
    },

    takeAttempt(codeId, at) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`UPDATE codes SET attempts = attempts + 1
                WHERE id = ${codeId} AND attempts < ${CODE_ATTEMPTS} AND expires_at > ${stamp(at)}
                  AND id = (SELECT newest.id FROM codes AS newest
                            WHERE newest.request_id = codes.request_id
                            ORDER BY newest.rowid DESC LIMIT 1)
                RETURNING attempts`,
        )
        let row = result.rows?.[0]
        return row === undefined ? null : Number(row['attempts'])
      })
    },

    sweepDecided(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM requests WHERE coalesce(done_at, declined_at) < ${stamp(before)}`,
        )
        return result.affectedRows ?? 0
      })
    },

    sweepOutcomes(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM request_outcomes WHERE created_at < ${stamp(before)}`,
        )
        return result.affectedRows ?? 0
      })
    },

    sweepUnverified(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM requests WHERE verified_at IS NULL AND created_at < ${stamp(before)}`,
        )
        return result.affectedRows ?? 0
      })
    },

    /* In the queue as a whole, so two codes for one address entered at once are read one after
       the other: the second sees the first waiting. */
    verify(request, codeId, proposedAddress, at, keepFor) {
      return oneAtATime(database, () => verifyNow(request, codeId, proposedAddress, at, keepFor))
    },

    waitingSince(contactEmail, kind) {
      return waitingSince(normalizeEmail(contactEmail), kind)
    },

    async waitingCounts() {
      let result = await database.exec(
        sql`SELECT kind, count(*) AS waiting FROM requests
            WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL
            GROUP BY kind`,
      )
      return new Map(
        (result.rows ?? []).map((row) => [String(row['kind']), Number(row['waiting'])]),
      )
    },

    async waitingSummary(kind) {
      /* Every stamp has the same width, so the smallest text is the earliest instant. */
      let result = await database.exec(
        sql`SELECT count(*) AS waiting, min(verified_at) AS oldest FROM requests
            WHERE kind = ${kind} AND verified_at IS NOT NULL AND done_at IS NULL
              AND declined_at IS NULL`,
      )
      let row = result.rows?.[0] ?? {}
      return { count: Number(row['waiting'] ?? 0), oldestAt: instantOf(row['oldest']) }
    },
  }

  async function verifyNow(
    request: { contactEmail: string; id: string; kind: string },
    codeId: string,
    proposedAddress: string | null,
    at: Temporal.Instant,
    keepFor: { source: string | null; tokenHash: string } | undefined,
  ): Promise<Verification> {
    async function keep(
      transaction: Pick<Database, 'exec'>,
      outcome: 'sent' | 'waiting',
      since: Temporal.Instant,
    ) {
      if (keepFor === undefined) return
      await transaction.exec(
        sql`INSERT INTO request_outcomes
              (token_hash, contact_email, outcome, since, source, created_at)
            VALUES (${keepFor.tokenHash}, ${request.contactEmail}, ${outcome}, ${stamp(since)},
              ${keepFor.source}, ${stamp(at)})
            ON CONFLICT (token_hash) DO NOTHING`,
      )
    }

    /* Read again in the queue: a second submit of the same code finds its request verified by
       the first and must leave it standing. */
    let current = await database.exec(
      sql`SELECT verified_at FROM requests WHERE id = ${request.id}`,
    )
    let row = current.rows?.[0]
    let verifiedAt = row === undefined ? null : instantOf(row['verified_at'])
    if (verifiedAt !== null) return { isNew: false, outcome: 'sent', verifiedAt }

    let since = await waitingSince(request.contactEmail, request.kind, request.id)
    if (since === null && row === undefined) return { outcome: 'gone' }
    if (row !== undefined && !(await isNewest(request.id, codeId))) return { outcome: 'stale' }
    if (since === null) {
      try {
        await database.transaction(async (transaction) => {
          await transaction.exec(
            sql`UPDATE requests
                  SET verified_at = ${stamp(at)}, proposed_address = ${proposedAddress},
                      form_token_hash = NULL, form_key_hash = NULL
                  WHERE id = ${request.id} AND verified_at IS NULL`,
          )
          await transaction.exec(sql`UPDATE codes SET used_at = ${stamp(at)} WHERE id = ${codeId}`)
          await keep(transaction, 'sent', at)
        })
        return { isNew: true, outcome: 'sent', verifiedAt: at }
      } catch (error) {
        /* The queue keeps two verifications apart; the index of waiting requests is the last word
           should anything else ever write one: the loser is the second request `10d` describes. */
        if (!isUniqueViolation(error)) throw error
        since = await waitingSince(request.contactEmail, request.kind, request.id)
        if (since === null) throw error
      }
    }
    let waitingFrom = since
    await database.transaction(async (transaction) => {
      await transaction.exec(sql`DELETE FROM requests WHERE id = ${request.id}`)
      await keep(transaction, 'waiting', waitingFrom)
    })
    return { outcome: 'waiting', since }
  }
}
