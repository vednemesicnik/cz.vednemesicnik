import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Database } from 'remix/data-table'

import { stamp } from '../domain/time.ts'
import { invitedPeople, invitees, notices, type NoticesRow } from './schema.generated.ts'

/* The rows a test needs in number before a limit is reached: a day of e-mails, a full meeting. */

/** Writes `count` e-mails that left for the meeting `key` at `at`, to one of its invitees. */
export async function insertSentNotices(
  database: Database,
  sent: {
    at: Temporal.Instant
    count: number
    key: string
    kind: NoticesRow['kind']
    organiser: string
  },
): Promise<void> {
  let invitee = await database.findOne(invitees, { where: { meeting_key: sent.key } })
  let rows = Array.from({ length: sent.count }, (): NoticesRow => {
    return {
      created_at: stamp(sent.at),
      id: newRowId(),
      /* A visitor asked to confirm a vote is invited only by confirming it. */
      invitee_id: sent.kind === 'vote-confirmation' ? null : invitee!.id,
      kind: sent.kind,
      mail_key: newRowId(),
      meeting_key: sent.key,
      organiser_email: sent.organiser,
      status: 'sent',
      told_ends_at: null,
      told_place: null,
      told_starts_at: null,
    }
  })
  await database.createMany(notices, rows)
}

/** Invites members of the domain to the meeting `key` until it has `total` invitees. */
export async function fillInvitees(
  database: Database,
  key: string,
  total: number,
): Promise<string[]> {
  let count = total - (await database.count(invitees, { where: { meeting_key: key } }))
  let added = Array.from(
    { length: count },
    (_, index) => `doplneny-${index + 1}@vednemesicnik.test`,
  )
  for (let email of added) {
    await database.create(invitedPeople, { email, kind: 'domain' })
    await database.create(invitees, { email, id: newRowId(), meeting_key: key })
  }
  return added
}
