import type { Meeting } from '../../data/meetings.server.ts'
import type { OrganiserParts } from './meeting-page.tsx'

/**
 * Whether the page draws the vote form: while voting, and for the organiser only where they opened
 * it (`14a`).
 */
export function isVoteFormShown(
  meeting: Pick<Meeting, 'state'>,
  organiserParts: Pick<OrganiserParts, 'isVoteFormOpen'> | undefined,
): boolean {
  return meeting.state === 'voting' && (organiserParts?.isVoteFormOpen ?? true)
}
