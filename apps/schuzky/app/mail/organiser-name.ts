import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import type { Meeting } from '../data/meetings.server.ts'

export type OrganiserNameOf = ReturnType<typeof createOrganiserNameOf>

/**
 * The organiser's name as Google last gave it, else as the meeting has it, which is where it stands
 * once the app no longer keeps their sign-in, else their address.
 */
export function createOrganiserNameOf({ people }: { people: Pick<PeopleStore, 'find'> }) {
  async function organiserNameOf(meeting: Meeting): Promise<string> {
    let organiserRow = meeting.invitees.find((invitee) => invitee.email === meeting.organiser)
    return (
      (await people.find(meeting.organiser))?.displayName ?? organiserRow?.name ?? meeting.organiser
    )
  }

  return organiserNameOf
}
