import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { clearWriteAheadLog, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { Donation, Donor } from '../domain/donation-form.ts'
import { DONATION_KIND } from '../domain/request-kinds.ts'
import {
  donationAccounts,
  donationDetails,
  type DonationDetailsRow,
  limitEvents,
  requestOutcomes,
  requests,
} from './schema.generated.ts'

/**
 * What a donation request holds beside the common fields of `requests.server.ts`: the year, the
 * donor and the accounts the donation came from. Deciding a donation request deletes it, with
 * everything the app holds about it (product § States).
 */

/** A row of the donations' queue (`21a`). */
export type ListedDonation = {
  contactEmail: string
  id: string
  /** The person's whole name, or the company's. */
  name: string
  verifiedAt: Temporal.Instant
  year: number
}

export type DonationStore = {
  /** Deletes a waiting request and all of its data; `false` when somebody decided it first. */
  deleteWaiting(requestId: string): Promise<boolean>
  /** What the request with this id asks a confirmation for, or `null`. */
  find(requestId: string): Promise<Donation | null>
  /** The waiting requests, the one waiting longest first. */
  listWaiting(): Promise<ListedDonation[]>
}

/** Writes a new request's donation, in the transaction that creates the request. */
export async function createDonation(
  transaction: Database,
  requestId: string,
  { accounts, city, donor, postalCode, street, year }: Donation,
): Promise<void> {
  await transaction.create(donationDetails, {
    birth_date: donor.type === 'person' ? donor.birthDate : null,
    city,
    company_name: donor.type === 'company' ? donor.companyName : null,
    company_number: donor.type === 'person' ? null : donor.companyNumber,
    donor_type: donor.type,
    id: newRowId(),
    postal_code: postalCode,
    request_id: requestId,
    street,
    year,
  })
  for (let account of accounts) {
    await transaction.create(donationAccounts, { account, id: newRowId(), request_id: requestId })
  }
}

export function createDonationStore(database: Database): DonationStore {
  return {
    deleteWaiting(requestId) {
      return oneAtATime(database, async () => {
        let isDeleted = await database.transaction(async (transaction) => {
          let where = { id: requestId, kind: DONATION_KIND.id }
          let request = await transaction.findOne(requests, { where })
          if (request === null || request.verified_at === null) return false
          let details = await transaction.findOne(donationDetails, {
            where: { request_id: requestId },
          })
          /* What `/sent` would still tell the donor's browser names the address and the year. */
          await transaction.deleteMany(requestOutcomes, {
            where: { contact_email: request.contact_email, donation_year: details?.year ?? null },
          })
          /* The codes sent to the address, which their limit counts for an hour. */
          await transaction.deleteMany(limitEvents, {
            where: { key: request.contact_email, kind: 'code' },
          })
          await transaction.deleteMany(requests, { where })
          return true
        })
        if (isDeleted) await clearWriteAheadLog(database)
        return isDeleted
      })
    },

    async find(requestId) {
      let request = await database.find(requests, requestId)
      let details = await database.findOne(donationDetails, { where: { request_id: requestId } })
      if (request === null || details === null) return null
      /* In SQL, because the builder has no `rowid`, which keeps the donor's order. */
      let accounts = await database.exec(
        sql`SELECT * FROM donation_accounts WHERE request_id = ${requestId} ORDER BY rowid`,
      )
      return {
        accounts: readTableRows(donationAccounts, accounts).map((row) => row.account),
        city: details.city,
        donor: donorOf(details, request.first_name ?? '', request.last_name ?? ''),
        postalCode: details.postal_code,
        street: details.street,
        year: details.year,
      }
    },

    async listWaiting() {
      let result = await database.exec(
        sql`SELECT requests.id, requests.contact_email, requests.verified_at, donation_details.year,
              coalesce(donation_details.company_name,
                       requests.first_name || ' ' || requests.last_name) AS donor_name
            FROM requests JOIN donation_details ON donation_details.request_id = requests.id
            WHERE requests.kind = ${DONATION_KIND.id} AND requests.verified_at IS NOT NULL
            ORDER BY requests.verified_at, requests.rowid`,
      )
      return (result.rows ?? []).map((raw) => {
        let row = readRow('requests', raw)
        return {
          contactEmail: row.text('contact_email'),
          id: row.text('id'),
          name: row.text('donor_name'),
          verifiedAt: Temporal.Instant.from(row.text('verified_at')),
          year: row.integer('year'),
        }
      })
    },
  }
}

/* The table's `CHECK`s give each type its own columns. */
function donorOf(details: DonationDetailsRow, firstName: string, lastName: string): Donor {
  let { birth_date, company_name, company_number, donor_type } = details
  switch (donor_type) {
    case 'company':
      return { companyName: company_name!, companyNumber: company_number!, type: donor_type }
    case 'person':
      return { birthDate: birth_date!, firstName, lastName, type: donor_type }
    case 'sole_trader':
      return { companyNumber: company_number!, firstName, lastName, type: donor_type }
  }
}
