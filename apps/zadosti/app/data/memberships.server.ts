import type { Database } from 'remix/data-table'
import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { newApplicationCode } from '../domain/application-code.server.ts'
import { admissionDeadline } from '../domain/admission-deadline.ts'
import type { ScanType } from '../domain/declaration-scan.ts'
import { MEMBERSHIP_KIND } from '../domain/request-kinds.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import {
  codes,
  limitEvents,
  membershipAdmissions,
  membershipDetails,
  type MembershipDetailsRow,
  membershipScans,
  requestOutcomes,
  requests,
  type RequestsRow,
} from './schema.generated.ts'
import {
  isUniqueViolation,
  keepOutcome,
  type KeptOutcome,
  newestCode,
  waitingSince,
} from './verification.server.ts'

/**
 * What an application for membership holds beside the common fields of `requests.server.ts`. The
 * name and the contact address are the request's own.
 *
 * Until the signed declaration comes it is a draft: a request without `verified_at`, which the
 * association does not see. The right code proves the address and keeps the draft for 30 days.
 */
export type Membership = {
  address: string
  /** `2009-05-14`. */
  birthDate: string
  /** With the spaces as the applicant typed them; empty for none. */
  phone: string
}

export type StoredMembership = Membership & {
  /** When the right code proved the contact address; `null` until then. */
  addressVerifiedAt: Temporal.Instant | null
  applicationCode: string
}

/** What the declaration states, as its applicant fills it in. */
type Details = Membership & { firstName: string; lastName: string }

/** The signed declaration's file, stored under `id` before its row is written. */
export type NewScan = {
  /** The details the sheet states: those of the draft when its upload began. */
  details: Details
  id: string
  size: number
  type: ScanType
}

type Applicant = { contactEmail: string; id: string; kind: string; scope: string }

/** A browser an outcome is kept for: the application says the rest. */
type Browser = Pick<KeptOutcome, 'tokenHash'>

/** An application from the address waited already: this one is gone, that one stays. */
type AlreadyWaiting = { outcome: 'waiting'; since: Temporal.Instant }

export type AddressProof =
  | AlreadyWaiting
  | { outcome: 'proven' }
  /** The draft is no longer there: the sweep took it before the code came. */
  | { outcome: 'gone' }
  /** A newer code was asked for while this one was entered: only the newest counts. */
  | { outcome: 'stale' }

export type Submission =
  | AlreadyWaiting
  | { applicationCode: string; outcome: 'sent' }
  /** The details were corrected meanwhile: the sheet states the old ones, and the draft stays. */
  | { outcome: 'corrected' }
  /** No draft has the id: it was sent, deleted or swept meanwhile. */
  | { outcome: 'gone' }

/** The signed declaration of an application that was sent. */
export type StoredScan = { id: string; size: number; type: ScanType }

export type MembershipStore = {
  /**
   * Deletes an application that was sent, with everything it holds, and leaves nothing of it in the
   * file. The declaration's own file is the caller's to remove (`ScanFiles`).
   *
   * @returns `gone` when it ended meanwhile, and `admitting` when its admission has to be finished
   *   first (`admissions.server.ts`), which leaves it whole.
   */
  close(requestId: string): Promise<'admitting' | 'closed' | 'gone'>
  /**
   * Changes a draft's details, all but the address its code proved.
   *
   * @returns `gone` when no draft has the id.
   */
  correct(requestId: string, details: Details): Promise<'corrected' | 'gone' | 'unchanged'>
  /**
   * Deletes a draft with everything it holds and leaves nothing of it in the file.
   *
   * @returns `gone` when no draft has the id: it was sent, deleted or swept meanwhile.
   */
  discard(requestId: string): Promise<'discarded' | 'gone'>
  /** What the application of the request with this id holds, or `null`. */
  find(requestId: string): Promise<StoredMembership | null>
  /** What is known of the signed declaration of the request with this id, or `null` for none. */
  findScan(requestId: string): Promise<StoredScan | null>
  /**
   * The right code was entered: the draft is kept for its signed declaration, unless an
   * application from the address waits, which deletes it (`10s`).
   */
  proveAddress(
    applicant: Applicant,
    codeId: string,
    at: Temporal.Instant,
    keepFor: Browser,
  ): Promise<AddressProof>
  /** The ids of the files the database knows, for the sweep of those it does not. */
  scanIds(): Promise<Set<string>>
  /**
   * Sends a draft whose address was proved, with its signed declaration: from now on it waits for
   * the association. When another from the address came first, this one is deleted (`10s`).
   */
  submit(
    applicant: Applicant,
    scan: NewScan,
    at: Temporal.Instant,
    keepFor: Browser,
  ): Promise<Submission>
  /**
   * Deletes the applications whose last day for recording an admission has passed, all but those
   * whose admission has to be finished.
   *
   * @param today The day on the association's clock.
   * @returns How many went.
   */
  sweepUnadmitted(today: Temporal.PlainDate): Promise<number>
}

/** Writes a new request's application, in the transaction that creates the request. */
export async function createMembership(
  transaction: Database,
  requestId: string,
  { address, birthDate, phone }: Membership,
): Promise<void> {
  await transaction.create(membershipDetails, {
    address,
    application_code: newApplicationCode(),
    birth_date: birthDate,
    id: newRowId(),
    phone: phone === '' ? null : phone,
    request_id: requestId,
  })
}

/** Whether an admission of the application was begun and is not finished. */
async function isAdmitting(database: Database, requestId: string): Promise<boolean> {
  let where = { request_id: requestId }
  return (await database.findOne(membershipAdmissions, { where })) !== null
}

/**
 * Deletes an application that was sent, with everything the database holds of it. Whoever calls it
 * erases what it leaves in the file once the transaction is over (`eraseDeletedRows`).
 *
 * @returns Whether there was one.
 */
export async function deleteApplication(
  transaction: Database,
  requestId: string,
): Promise<boolean> {
  let where = { id: requestId, kind: MEMBERSHIP_KIND.id }
  let request = await transaction.findOne(requests, { where })
  if (request === null || request.verified_at === null) return false
  /* What `/sent` would still tell the applicant's browsers: that it was sent, or that it waited
     when another came. Both name the address and when this one was sent. */
  await transaction.deleteMany(requestOutcomes, {
    where: { contact_email: request.contact_email, since: request.verified_at },
  })
  /* The codes sent to the address, which their limit counts for an hour. */
  await transaction.deleteMany(limitEvents, {
    where: { key: request.contact_email, kind: 'code' },
  })
  await transaction.deleteMany(requests, { where })
  return true
}

/** Whether a draft holds these details already. */
function isHolding(request: RequestsRow, stored: MembershipDetailsRow, details: Details): boolean {
  return (
    request.first_name === details.firstName &&
    request.last_name === details.lastName &&
    stored.address === details.address &&
    stored.birth_date === details.birthDate &&
    (stored.phone ?? '') === details.phone
  )
}

export function createMembershipStore(database: Database): MembershipStore {
  async function detailsOf(requestId: string) {
    return database.findOne(membershipDetails, { where: { request_id: requestId } })
  }

  /** Deletes a draft whose address has an application waiting, and keeps that for its browser. */
  async function giveWay(
    { contactEmail, id }: Applicant,
    since: Temporal.Instant,
    at: Temporal.Instant,
    { tokenHash }: Browser,
  ): Promise<AlreadyWaiting> {
    await database.transaction(async (transaction) => {
      await transaction.deleteMany(requests, { where: { id, verified_at: null } })
      let ended = { contactEmail, outcome: 'waiting', since } as const
      let keepFor = { applicationCode: null, donationYear: null, source: null, tokenHash }
      await keepOutcome(transaction, ended, keepFor, at)
    })
    return { outcome: 'waiting', since }
  }

  async function proveNow(
    applicant: Applicant,
    codeId: string,
    at: Temporal.Instant,
    keepFor: Browser,
  ): Promise<AddressProof> {
    let details = await detailsOf(applicant.id)
    if (details === null) return { outcome: 'gone' }
    /* The same code sent twice: the first submit proved the address. */
    if (details.address_verified_at !== null) return { outcome: 'proven' }
    if ((await newestCode(database, applicant.id))?.id !== codeId) return { outcome: 'stale' }

    let since = await waitingSince(database, applicant, applicant.id)
    if (since !== null) return giveWay(applicant, since, at, keepFor)
    await database.transaction(async (transaction) => {
      let proven = { address_verified_at: stamp(at) }
      await transaction.update(membershipDetails, details.id, proven)
      await transaction.update(codes, codeId, { used_at: stamp(at) })
    })
    return { outcome: 'proven' }
  }

  async function submitNow(
    applicant: Applicant,
    { details: signed, ...scan }: NewScan,
    at: Temporal.Instant,
    keepFor: Browser,
  ): Promise<Submission> {
    let request = await database.find(requests, applicant.id)
    let details = await detailsOf(applicant.id)
    if (request === null || request.verified_at !== null || !details?.address_verified_at) {
      return { outcome: 'gone' }
    }
    if (!isHolding(request, details, signed)) return { outcome: 'corrected' }
    let applicationCode = details.application_code
    let since = await waitingSince(database, applicant, applicant.id)
    if (since === null) {
      try {
        await database.transaction(async (transaction) => {
          await transaction.update(requests, applicant.id, {
            form_key_hash: null,
            form_token_hash: null,
            verified_at: stamp(at),
          })
          await transaction.create(membershipScans, { ...scan, request_id: applicant.id })
          await keepOutcome(
            transaction,
            { contactEmail: applicant.contactEmail, outcome: 'sent', since: at },
            { applicationCode, donationYear: null, source: null, tokenHash: keepFor.tokenHash },
            at,
          )
        })
        return { applicationCode, outcome: 'sent' }
      } catch (error) {
        /* The index of waiting requests is the last word on one application for an address. */
        if (!isUniqueViolation(error)) throw error
        since = await waitingSince(database, applicant, applicant.id)
        if (since === null) throw error
      }
    }
    return giveWay(applicant, since, at, keepFor)
  }

  return {
    close(requestId) {
      return oneAtATime(database, async () => {
        let outcome = await database.transaction(
          async (transaction): ReturnType<MembershipStore['close']> => {
            if (await isAdmitting(transaction, requestId)) return 'admitting'
            return (await deleteApplication(transaction, requestId)) ? 'closed' : 'gone'
          },
        )
        if (outcome === 'closed') await eraseDeletedRows(database)
        return outcome
      })
    },

    correct(requestId, corrected) {
      let { address, birthDate, firstName, lastName, phone } = corrected
      return oneAtATime(database, async () => {
        let request = await database.find(requests, requestId)
        let details = await detailsOf(requestId)
        if (request === null || request.verified_at !== null || details === null) return 'gone'
        if (isHolding(request, details, corrected)) return 'unchanged'
        await database.transaction(async (transaction) => {
          let name = { first_name: firstName, last_name: lastName }
          await transaction.update(requests, requestId, name)
          await transaction.update(membershipDetails, details.id, {
            address,
            birth_date: birthDate,
            phone: phone === '' ? null : phone,
          })
        })
        return 'corrected'
      })
    },

    discard(requestId) {
      return oneAtATime(database, async () => {
        let { affectedRows } = await database.deleteMany(requests, {
          where: { id: requestId, verified_at: null },
        })
        if (affectedRows === 0) return 'gone'
        await eraseDeletedRows(database)
        return 'discarded'
      })
    },

    async find(requestId) {
      let details = await detailsOf(requestId)
      if (details === null) return null
      return {
        address: details.address,
        addressVerifiedAt: optionalInstant(details.address_verified_at),
        applicationCode: details.application_code,
        birthDate: details.birth_date,
        phone: details.phone ?? '',
      }
    },

    async findScan(requestId) {
      let row = await database.findOne(membershipScans, { where: { request_id: requestId } })
      return row === null ? null : { id: row.id, size: row.size, type: row.type }
    },

    proveAddress(applicant, codeId, at, keepFor) {
      return oneAtATime(database, () => proveNow(applicant, codeId, at, keepFor))
    },

    async scanIds() {
      return new Set((await database.findMany(membershipScans)).map(({ id }) => id))
    },

    submit(applicant, scan, at, keepFor) {
      return oneAtATime(database, () => submitNow(applicant, scan, at, keepFor))
    },

    sweepUnadmitted(today) {
      return oneAtATime(database, async () => {
        let applications = await database.findMany(requests, {
          where: { kind: MEMBERSHIP_KIND.id },
        })
        let expired = applications.filter((application) => {
          let sentAt = optionalInstant(application.verified_at)
          return sentAt !== null && Temporal.PlainDate.compare(today, admissionDeadline(sentAt)) > 0
        })
        let deleted = 0
        for (let { id } of expired) {
          if (await isAdmitting(database, id)) continue
          await database.delete(requests, id)
          deleted += 1
        }
        return deleted
      })
    },
  }
}
