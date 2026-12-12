import type { Meeting } from '../../data/meetings.server.ts'
import type { UserStore } from '../../data/users.server.ts'

export type OrganiserNameOf = ReturnType<typeof createOrganiserNameOf>

/** The organiser's name as their account has it, else as the meeting does, else their address. */
export function createOrganiserNameOf({ users }: { users: Pick<UserStore, 'find'> }) {
  async function organiserNameOf(meeting: Meeting): Promise<string> {
    let organiserRow = meeting.invitees.find((invitee) => invitee.email === meeting.organiser)
    return (
      (await users.find(meeting.organiser))?.displayName ?? organiserRow?.name ?? meeting.organiser
    )
  }

  return organiserNameOf
}
