import type { Database } from 'remix/data-table'
import { and, gte, isNull, lt, ne, notNull, or, sql } from 'remix/data-table'

import { CODE_ATTEMPTS, CODE_LIFETIME } from '../domain/code.ts'
import { normalizeEmail } from '../domain/email.ts'
import type { Donation } from '../domain/donation-form.ts'
import type { AccountRole } from '../domain/request-form.ts'
import { ENROLMENT_KIND } from '../domain/request-kinds.ts'
import { type DecidedState, requestStateOf, type RequestState } from '../domain/request-state.ts'
import type { Acceptance } from '../domain/roster.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { createDonation } from './donations.server.ts'
import {
  createEnrolment,
  type Enrolment,
  hasUnconfirmedAttempt,
  storeAcceptance,
} from './enrolments.server.ts'
import {
  codes,
  type CodesRow,
  requestEvents,
  type RequestEventsRow,
  requestOutcomes,
  type RequestOutcomesRow,
  requests,
  type RequestsRow,
} from './schema.generated.ts'

/**
 * The applicants' requests and their codes (architecture § Data model). The state of a request
 * comes from its timestamps: a request without `verified_at` is _Neověřená_, which nobody but
 * the browser holding its cookie ever sees. Every request has a kind (`app/domain/request-kinds.ts`),
 * and every list, count and summary reads one kind at a time.
 */

/** A request whose code was not entered yet, as the code step and _Opravit údaje_ read it. */
export type UnverifiedRequest = {
  contactEmail: string
  /** Empty for a request that names a company (`donations.server.ts`), as `lastName` is. */
  firstName: string
  id: string
  kind: string
  lastName: string
  message: string
  /** What the account is for; `null` for a request of another kind. */
  role: AccountRole | null
  /** What tells the address's requests of the kind apart; empty when it may have one only. */
  scope: string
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
  /** What a request of the kind `donation` holds beside the common fields. */
  donation?: Donation
  /** What a request of the kind `enrolment` holds beside the common fields. */
  enrolment?: Enrolment
  /** `null` with `lastName` for a request that names no person. */
  firstName: string | null
  /** The hash of the form's one-time key, `null` for a form sent without one. */
  formKeyHash: string | null
  kind: string
  lastName: string | null
  message: string
  /** The browser's earlier unverified request, which this one replaces. */
  replacesTokenHash: string | null
  /** What the account is for; `null` for a request of another kind. */
  role: AccountRole | null
  /** What tells the address's requests of the kind apart; empty when it may have one only. */
  scope: string
  source: string | null
  tokenHash: string
}

/**
 * What `/sent` says after the right code (`10c`, `10d`), kept for the browser whose answer was
 * lost on the way: its cookie still carries the token the code step had.
 */
export type RequestOutcome = {
  /** The year a donation confirmation was asked for; `null` for another kind. */
  donationYear: number | null
  email: string
  outcome: 'sent' | 'waiting'
  /** When the request that waits started waiting. */
  since: Temporal.Instant
  source: string | null
}

/** The browser an outcome is kept for, with what `/sent` says beside it. */
export type KeptOutcome = {
  donationYear: number | null
  source: string | null
  tokenHash: string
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
 * What is decided about a waiting request (`20d`, `20e`, `22d`–`22f`). An account marked done
 * carries no address: the app does not know the one created in the Admin console (#1222). An
 * enrolment marked done is accepted, with what the roster answered.
 */
export type DecisionInput =
  | { acceptance?: Acceptance; kind: 'done' }
  | { kind: 'declined'; reason: string }

/**
 * How a request ended (`20n`, `20o`): what the applicant was told, by whom and when, and when
 * the mail service took the e-mail saying so (`null` until it did, `20p`).
 */
export type Decision = ({ kind: 'done' } | { kind: 'declined'; reason: string }) & {
  at: Temporal.Instant
  by: string | null
  mailedAt: Temporal.Instant | null
}

/** A request whose code was entered, as the administrators' pages read it (`20b`, `20c`). */
export type VerifiedRequest = {
  contactEmail: string
  /** `null` while the request waits. */
  decision: Decision | null
  /** Empty for a request that names a company (`donations.server.ts`), as `lastName` is. */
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

/**
 * Which e-mail failed: the deciders' notice, the applicant's after a decision, or the one that
 * ends a donation request.
 */
export type FailedMail = 'declined' | 'done' | 'ended' | 'notice'

/** One line of a request's history, newest first (`20l`). */
export type RequestEvent =
  | {
      administrator: string | null
      at: Temporal.Instant
      id: string
      kind: 'unconfirmed' | DecidedState
    }
  | {
      administrator: string | null
      at: Temporal.Instant
      id: string
      kind: 'corrected'
      /** The name an enrolment had before; `null` for another kind. */
      previousName: string | null
    }
  | { at: Temporal.Instant; id: string; kind: 'mail_failed'; mail: FailedMail }

export type NameCorrection =
  | { outcome: 'corrected' }
  /** The name was saved as it already stood: nothing is written. */
  | { outcome: 'unchanged' }
  /** The request was done or declined in the meantime: the name stays. */
  | { outcome: 'decided' }
  /** The roster may already have the person under this name (`22k`): the name stays. */
  | { outcome: 'unconfirmed' }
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
   * computed again, and writes who did it into the history, for an enrolment with the name it had,
   * in one transaction.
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
   * Marks a waiting request done, or declined with the reason, stores an enrolment's acceptance
   * and writes who did it into the history, in one transaction. A decision is never changed.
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
  /** The unverified request of a kind that a cookie's token is bound to, or `null`. */
  findUnverified(tokenHash: string, kind: string): Promise<UnverifiedRequest | null>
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
   * key created none of the kind, or its request was verified or swept meanwhile.
   */
  resumeByFormKey(
    formKeyHash: string,
    tokenHash: string,
    kind: string,
  ): Promise<UnverifiedRequest | null>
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
   * The right code was entered. Unless a request of the same kind and scope from the same address
   * is already waiting, this one waits from now on with its proposed address; if one is, this one
   * is deleted (`10d`).
   *
   * @param keepFor The browser that entered it: what it ended in is kept for its token, in the
   *   same transaction, so a send whose answer was lost finds `10c` or `10d` (`10g`).
   */
  verify(
    request: Pick<UnverifiedRequest, 'contactEmail' | 'id' | 'kind' | 'scope'>,
    codeId: string,
    proposedAddress: string | null,
    at: Temporal.Instant,
    keepFor?: KeptOutcome,
  ): Promise<Verification>
  /**
   * When the request of a kind from this address started waiting, for a kind an address may have
   * one waiting request of (an empty scope), or `null` when none is _Čeká_: never asked, not verified, done and declined alike (the status API, `30b`).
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

/* _Čeká_: verified, neither done nor declined. */
const IS_WAITING = and(
  notNull(requests.verified_at),
  isNull(requests.done_at),
  isNull(requests.declined_at),
)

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

function unverifiedOf(row: RequestsRow): UnverifiedRequest {
  return {
    contactEmail: row.contact_email,
    firstName: row.first_name ?? '',
    id: row.id,
    kind: row.kind,
    lastName: row.last_name ?? '',
    message: row.message ?? '',
    role: row.account_role,
    scope: row.scope,
    source: row.source,
  }
}

function decisionOf(row: RequestsRow, by: string | null): Decision | null {
  let decided = { by, mailedAt: optionalInstant(row.decision_mailed_at) }
  if (row.done_at !== null) {
    return { ...decided, at: Temporal.Instant.from(row.done_at), kind: 'done' }
  }
  if (row.declined_at !== null) {
    let reason = row.decline_reason ?? ''
    return { ...decided, at: Temporal.Instant.from(row.declined_at), kind: 'declined', reason }
  }
  return null
}

function eventOf(row: RequestEventsRow, administrator: string | null): RequestEvent {
  let { id, kind } = row
  let at = Temporal.Instant.from(row.at)
  /* The table's `CHECK` gives every `mail_failed`, and nothing else, its `mail`. */
  if (kind === 'mail_failed') return { at, id, kind, mail: row.mail! }
  return kind === 'corrected'
    ? { administrator, at, id, kind, previousName: row.previous_name }
    : { administrator, at, id, kind }
}

/*
 * The ordering column of each state: the one waiting longest, or decided longest ago, first, and
 * of two at the same moment the one written first. In SQL, because the builder has no `rowid`.
 */
function listQuery(kind: string, state: Exclude<RequestState, 'unverified'>) {
  switch (state) {
    case 'declined':
      return sql`SELECT * FROM requests
        WHERE kind = ${kind} AND verified_at IS NOT NULL AND declined_at IS NOT NULL
          AND done_at IS NULL
        ORDER BY declined_at, rowid`
    case 'done':
      return sql`SELECT * FROM requests
        WHERE kind = ${kind} AND verified_at IS NOT NULL AND done_at IS NOT NULL
        ORDER BY done_at, rowid`
    case 'waiting':
      return sql`SELECT * FROM requests
        WHERE kind = ${kind} AND verified_at IS NOT NULL AND done_at IS NULL
          AND declined_at IS NULL
        ORDER BY verified_at, rowid`
  }
}

export function createRequestStore(database: Database): RequestStore {
  async function waitingSince(
    asked: Pick<UnverifiedRequest, 'contactEmail' | 'kind' | 'scope'>,
    exceptId?: string,
  ): Promise<Temporal.Instant | null> {
    let { contactEmail, kind, scope } = asked
    let isAnother = exceptId === undefined ? and() : ne(requests.id, exceptId)
    let row = await database.findOne(requests, {
      where: and({ contact_email: contactEmail, kind, scope }, isAnother, IS_WAITING),
    })
    return optionalInstant(row?.verified_at ?? null)
  }

  /* The code written last, by `rowid`, which the builder lacks: a CUID says nothing about when. */
  async function newestCode(requestId: string): Promise<CodesRow | null> {
    let result = await database.exec(
      sql`SELECT * FROM codes WHERE request_id = ${requestId} ORDER BY rowid DESC LIMIT 1`,
    )
    return readTableRows(codes, result)[0] ?? null
  }

  async function createCode(
    connection: Database,
    requestId: string,
    codeHash: string,
    at: Temporal.Instant,
  ): Promise<string> {
    let id = newRowId()
    await connection.create(codes, {
      code_hash: codeHash,
      created_at: stamp(at),
      expires_at: stamp(at.add(CODE_LIFETIME)),
      id,
      request_id: requestId,
    })
    return id
  }

  return {
    addCode(requestId, codeHash, at) {
      return oneAtATime(database, () => createCode(database, requestId, codeHash, at))
    },

    createUnverified(request, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (request.replacesTokenHash !== null) {
            await transaction.deleteMany(requests, {
              where: {
                form_token_hash: request.replacesTokenHash,
                kind: request.kind,
                verified_at: null,
              },
            })
          }
          let requestId = newRowId()
          await transaction.create(requests, {
            account_role: request.role,
            contact_email: request.contactEmail,
            created_at: stamp(at),
            first_name: request.firstName,
            form_key_hash: request.formKeyHash,
            form_token_hash: request.tokenHash,
            id: requestId,
            kind: request.kind,
            last_name: request.lastName,
            message: request.message === '' ? null : request.message,
            scope: request.scope,
            source: request.source,
          })
          if (request.donation !== undefined) {
            await createDonation(transaction, requestId, request.donation)
          }
          if (request.enrolment !== undefined) {
            await createEnrolment(transaction, requestId, request.enrolment)
          }
          let codeId = await createCode(transaction, requestId, request.codeHash, at)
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
          let row = await transaction.find(requests, id)
          if (row === null || row.verified_at === null) return { outcome: 'gone' }
          if (row.done_at !== null || row.declined_at !== null) return { outcome: 'decided' }
          if (row.first_name === name.firstName && row.last_name === name.lastName) {
            return { outcome: 'unchanged' }
          }
          if (await hasUnconfirmedAttempt(transaction, id)) return { outcome: 'unconfirmed' }
          await transaction.update(requests, id, {
            first_name: name.firstName,
            last_name: name.lastName,
            proposed_address: name.proposedAddress,
          })
          await transaction.create(requestEvents, {
            at: stamp(at),
            id: newRowId(),
            kind: 'corrected',
            person_id: personId,
            previous_name:
              row.kind === ENROLMENT_KIND.id ? `${row.first_name} ${row.last_name}` : null,
            request_id: id,
          })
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
      let counts = readRow('requests', result.rows?.[0] ?? {})
      return {
        declined: counts.integer('declined'),
        done: counts.integer('done'),
        waiting: counts.integer('waiting'),
      }
    },

    async currentCode(requestId) {
      let row = await newestCode(requestId)
      if (row === null) return null
      return {
        attempts: row.attempts,
        codeHash: row.code_hash,
        expiresAt: Temporal.Instant.from(row.expires_at),
        id: row.id,
        sendFailedAt: optionalInstant(row.send_failed_at),
        sentAt: optionalInstant(row.sent_at),
      }
    },

    async findVerified(id) {
      /* In SQL, because the builder has neither `rowid` nor the name out of two columns. */
      let result = await database.exec(
        sql`SELECT requests.*, requests.rowid AS rowid,
              coalesce(people.display_name, people.email) AS person_name
            FROM requests LEFT JOIN people ON people.id = requests.decided_by
            WHERE requests.id = ${id} AND requests.verified_at IS NOT NULL`,
      )
      let [row] = readTableRows(requests, result)
      if (row === undefined) return null
      let joined = readRow('requests', result.rows![0]!)
      let verifiedAt = Temporal.Instant.from(row.verified_at!)
      let state = requestStateOf({
        declinedAt: optionalInstant(row.declined_at),
        doneAt: optionalInstant(row.done_at),
        verifiedAt,
      })
      return {
        contactEmail: row.contact_email,
        decision: decisionOf(row, joined.optionalText('person_name') || null),
        firstName: row.first_name ?? '',
        id: row.id,
        kind: row.kind,
        lastName: row.last_name ?? '',
        message: row.message ?? '',
        proposedAddress: row.proposed_address,
        role: row.account_role,
        rowid: joined.integer('rowid'),
        source: row.source,
        state: state === 'unverified' ? 'waiting' : state,
        verifiedAt,
      }
    },

    decide(id, decision, personId, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<DecisionRecord> => {
          let change: Partial<RequestsRow> =
            decision.kind === 'done'
              ? { done_at: stamp(at) }
              : { decline_reason: decision.reason, declined_at: stamp(at) }
          let { affectedRows } = await transaction.updateMany(
            requests,
            { ...change, decided_by: personId },
            { where: and({ id }, IS_WAITING) },
          )
          if (affectedRows === 0) {
            let row = await transaction.find(requests, id)
            return { outcome: row === null || row.verified_at === null ? 'gone' : 'decided' }
          }
          if (decision.kind === 'done' && decision.acceptance !== undefined) {
            await storeAcceptance(transaction, id, decision.acceptance)
          }
          await transaction.create(requestEvents, {
            at: stamp(at),
            id: newRowId(),
            kind: decision.kind,
            person_id: personId,
            request_id: id,
          })
          return { outcome: 'recorded' }
        }),
      )
    },

    async findOutcome(tokenHash, at) {
      let keptSince = gte(requestOutcomes.created_at, stamp(at.subtract(OUTCOME_KEPT_FOR)))
      let row = await database.findOne(requestOutcomes, {
        where: and({ token_hash: tokenHash }, keptSince),
      })
      if (row === null) return null
      return {
        donationYear: row.donation_year,
        email: row.contact_email,
        outcome: row.outcome,
        since: Temporal.Instant.from(row.since),
        source: row.source,
      }
    },

    async findUnverified(tokenHash, kind) {
      let row = await database.findOne(requests, {
        where: { form_token_hash: tokenHash, kind, verified_at: null },
      })
      return row === null ? null : unverifiedOf(row)
    },

    async history(id) {
      /* In SQL, because the builder has no `rowid`, which tells two events of one moment apart. */
      let result = await database.exec(
        sql`SELECT request_events.*, coalesce(people.display_name, people.email) AS person_name
            FROM request_events LEFT JOIN people ON people.id = request_events.person_id
            WHERE request_events.request_id = ${id}
            ORDER BY request_events.at DESC, request_events.rowid DESC`,
      )
      let names = (result.rows ?? []).map((row) =>
        readRow('people', row).optionalText('person_name'),
      )
      return readTableRows(requestEvents, result).map((row, index) =>
        eventOf(row, names[index] || null),
      )
    },

    async listByState(kind, state) {
      let result = await database.exec(listQuery(kind, state))
      return readTableRows(requests, result).map((row) => ({
        contactEmail: row.contact_email,
        firstName: row.first_name ?? '',
        id: row.id,
        kind: row.kind,
        lastName: row.last_name ?? '',
        role: row.account_role,
        verifiedAt: Temporal.Instant.from(row.verified_at!),
      }))
    },

    /* `updateMany` in these three, because a request may be swept while its e-mail is on its way:
       `update` throws when the row is gone. */
    markDecisionMailed(id, at) {
      return oneAtATime(database, async () => {
        let isDecided = or(notNull(requests.done_at), notNull(requests.declined_at))
        await database.updateMany(
          requests,
          { decision_mailed_at: stamp(at) },
          { where: and({ decision_mailed_at: null, id }, isDecided) },
        )
      })
    },

    markSendFailed(codeId, at) {
      return oneAtATime(database, async () => {
        let change: Partial<CodesRow> = { send_failed_at: stamp(at) }
        await database.updateMany(codes, change, { where: { id: codeId } })
      })
    },

    markSent(codeId, at) {
      return oneAtATime(database, async () => {
        await database.updateMany(codes, { sent_at: stamp(at) }, { where: { id: codeId } })
      })
    },

    recordMailFailed(id, mail, at) {
      return oneAtATime(database, async () => {
        /* Deciding a donation request deletes it, maybe while its e-mail is on its way. */
        if ((await database.find(requests, id)) === null) return
        await database.create(requestEvents, {
          at: stamp(at),
          id: newRowId(),
          kind: 'mail_failed',
          mail,
          request_id: id,
        })
      })
    },

    resumeByFormKey(formKeyHash, tokenHash, kind) {
      return oneAtATime(database, async () => {
        let row = await database.findOne(requests, {
          where: { form_key_hash: formKeyHash, kind, verified_at: null },
        })
        if (row === null) return null
        return unverifiedOf(await database.update(requests, row.id, { form_token_hash: tokenHash }))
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
        return row === undefined ? null : readRow('codes', row).integer('attempts')
      })
    },

    sweepDecided(before) {
      return oneAtATime(database, async () => {
        let decidedBefore = or(
          lt(requests.done_at, stamp(before)),
          and(isNull(requests.done_at), lt(requests.declined_at, stamp(before))),
        )
        let { affectedRows } = await database.deleteMany(requests, { where: decidedBefore })
        return affectedRows
      })
    },

    sweepOutcomes(before) {
      return oneAtATime(database, async () => {
        let keptBefore = lt(requestOutcomes.created_at, stamp(before))
        let { affectedRows } = await database.deleteMany(requestOutcomes, { where: keptBefore })
        return affectedRows
      })
    },

    sweepUnverified(before) {
      return oneAtATime(database, async () => {
        let unverifiedBefore = and(
          isNull(requests.verified_at),
          lt(requests.created_at, stamp(before)),
        )
        let { affectedRows } = await database.deleteMany(requests, { where: unverifiedBefore })
        return affectedRows
      })
    },

    /* In the queue as a whole, so two codes for one address entered at once are read one after
       the other: the second sees the first waiting. */
    verify(request, codeId, proposedAddress, at, keepFor) {
      return oneAtATime(database, () => verifyNow(request, codeId, proposedAddress, at, keepFor))
    },

    waitingSince(contactEmail, kind) {
      return waitingSince({ contactEmail: normalizeEmail(contactEmail), kind, scope: '' })
    },

    async waitingCounts() {
      let result = await database.exec(
        sql`SELECT kind, count(*) AS waiting FROM requests
            WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL
            GROUP BY kind`,
      )
      let counts = (result.rows ?? []).map((row) => readRow('requests', row))
      return new Map(counts.map((row) => [row.text('kind'), row.integer('waiting')]))
    },

    async waitingSummary(kind) {
      /* Every stamp has the same width, so the smallest text is the earliest instant. */
      let result = await database.exec(
        sql`SELECT count(*) AS waiting, min(verified_at) AS oldest FROM requests
            WHERE kind = ${kind} AND verified_at IS NOT NULL AND done_at IS NULL
              AND declined_at IS NULL`,
      )
      let summary = readRow('requests', result.rows?.[0] ?? {})
      return { count: summary.integer('waiting'), oldestAt: summary.optionalStamp('oldest') }
    },
  }

  async function verifyNow(
    request: Pick<UnverifiedRequest, 'contactEmail' | 'id' | 'kind' | 'scope'>,
    codeId: string,
    proposedAddress: string | null,
    at: Temporal.Instant,
    keepFor: KeptOutcome | undefined,
  ): Promise<Verification> {
    async function keep(
      transaction: Database,
      outcome: 'sent' | 'waiting',
      since: Temporal.Instant,
    ) {
      if (keepFor === undefined) return
      let kept: RequestOutcomesRow = {
        contact_email: request.contactEmail,
        created_at: stamp(at),
        donation_year: keepFor.donationYear,
        outcome,
        since: stamp(since),
        source: keepFor.source,
        token_hash: keepFor.tokenHash,
      }
      /* With nothing to update, the outcome already kept for the token stands. */
      await transaction.query(requestOutcomes).upsert(kept, { update: {} })
    }

    /* Read again in the queue: a second submit of the same code finds its request verified by
       the first and must leave it standing. */
    let row = await database.find(requests, request.id)
    let verifiedAt = optionalInstant(row?.verified_at ?? null)
    if (verifiedAt !== null) return { isNew: false, outcome: 'sent', verifiedAt }

    let since = await waitingSince(request, request.id)
    if (since === null && row === null) return { outcome: 'gone' }
    if (row !== null && (await newestCode(request.id))?.id !== codeId) return { outcome: 'stale' }
    if (since === null) {
      try {
        await database.transaction(async (transaction) => {
          await transaction.update(requests, request.id, {
            form_key_hash: null,
            form_token_hash: null,
            proposed_address: proposedAddress,
            verified_at: stamp(at),
          })
          await transaction.update(codes, codeId, { used_at: stamp(at) })
          await keep(transaction, 'sent', at)
        })
        return { isNew: true, outcome: 'sent', verifiedAt: at }
      } catch (error) {
        /* The queue keeps two verifications apart; the index of waiting requests is the last word
           should anything else ever write one: the loser is the second request `10d` describes. */
        if (!isUniqueViolation(error)) throw error
        since = await waitingSince(request, request.id)
        if (since === null) throw error
      }
    }
    let waitingFrom = since
    await database.transaction(async (transaction) => {
      await transaction.delete(requests, request.id)
      await keep(transaction, 'waiting', waitingFrom)
    })
    return { outcome: 'waiting', since }
  }
}
