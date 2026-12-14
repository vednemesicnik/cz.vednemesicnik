import { createAction } from 'remix/router'

import type { MeetingStore } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'

/**
 * _Teď ne_ (`13b`): the nudge to ask for an account stays away from this guest's page of this
 * meeting. The page has already hidden it and waits for no answer, so there is nothing to say, and
 * a repeat changes nothing.
 */
export function createDismissAccountPromptAction({
  meetings,
  viewerFor,
}: {
  meetings: Pick<MeetingStore, 'dismissAccountPrompt'>
  viewerFor: MeetingAccess['viewerFor']
}) {
  return createAction(routes.meetings.dismissAccountPrompt, {
    async handler(context) {
      let found = await viewerFor(context, context.params.key)
      if (found instanceof Response) return found
      if (found.viewer === null || found.viewer.kind !== 'guest')
        return new Response('Forbidden', { status: 403 })
      let { invitee, meeting } = found
      await meetings.dismissAccountPrompt({ at: now(), inviteeId: invitee.id, key: meeting.key })
      return new Response(null, { status: 204 })
    },
  })
}
