import type { Database } from 'remix/data-table'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { enrolmentDetails } from './schema.generated.ts'

/**
 * What an enrolment to the newsroom holds beside the common fields of `requests.server.ts`. The
 * name, the contact address and what the applicant would like to do are the request's own.
 */
export type Enrolment = {
  /** With the spaces as the applicant typed them. */
  phone: string
}

export type EnrolmentStore = {
  /** What the enrolment of the request with this id holds, or `null`. */
  find(requestId: string): Promise<Enrolment | null>
}

/** Writes a new request's enrolment, in the transaction that creates the request. */
export async function createEnrolment(
  transaction: Database,
  requestId: string,
  { phone }: Enrolment,
): Promise<void> {
  await transaction.create(enrolmentDetails, { id: newRowId(), phone, request_id: requestId })
}

export function createEnrolmentStore(database: Database): EnrolmentStore {
  return {
    async find(requestId) {
      let details = await database.findOne(enrolmentDetails, { where: { request_id: requestId } })
      return details === null ? null : { phone: details.phone }
    },
  }
}
