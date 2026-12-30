import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { MeetingInvitee } from './meetings.server.ts'

/** Whom meeting `key` invites, the organiser first, then in the order they were invited. */
export async function inviteesOf(database: Database, key: string): Promise<MeetingInvitee[]> {
  /* In SQL, because the builder has no `rowid`, the only order of the invitations. */
  let found = await database.exec(
    sql`SELECT invitees.*, invited_people.name, invited_people.kind
      FROM invitees JOIN invited_people ON invited_people.email = invitees.email
      WHERE invitees.meeting_key = ${key} ORDER BY invitees.rowid`,
  )
  return (found.rows ?? []).map((row) => {
    let invitee = readRow('invitees', row)
    return {
      arrivedVia: invitee.oneOf('arrived_via', ['invitation', 'open-link']),
      email: invitee.text('email'),
      id: invitee.text('id'),
      kind: invitee.oneOf('kind', ['domain', 'guest']),
      name: invitee.optionalText('name'),
      promptDismissedAt: invitee.optionalStamp('prompt_dismissed_at'),
      viaGroup: invitee.optionalText('via_group'),
      votedAt: invitee.optionalStamp('voted_at'),
    }
  })
}
