import type { Meeting, MeetingInvitee } from '../../data/meetings.server.ts'
import type { AppContext } from '../../router.ts'

import type { Viewer } from './meeting-page.tsx'

/** What the meeting's actions read of a request's context, loose as Settings' is. */
export type PageContext = { get(key: unknown): unknown; render: AppContext['render'] }

/** A meeting as one of its invitees opened it. */
export type FoundMeeting = {
  invitee: MeetingInvitee
  meeting: Meeting
  organiserName: string
  viewer: Viewer
}
