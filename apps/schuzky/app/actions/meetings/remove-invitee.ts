import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { Meeting, MeetingInvitee, MeetingStore } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { backToMeeting } from './open-link-change.ts'
import { removedMessage } from './open-link-text.ts'
import type { RenderMeeting } from './render-meeting.tsx'

/**
 * Somebody who came through the open link, by the id in the address (`17h`); nobody for an id that
 * cannot be a row's.
 */
function joinedAt(meeting: Meeting, id: string): MeetingInvitee | undefined {
  if (!isRowId(id)) return undefined
  return meeting.invitees.find((invitee) => invitee.id === id && invitee.arrivedVia === 'open-link')
}

/** _Odebrat z pozvaných?_ (`17h`): the dialog and the removal it sends. */
export function createRemoveInviteeActions({
  meetings,
  organisedAt,
  renderMeeting,
}: {
  meetings: Pick<MeetingStore, 'removeJoined'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askRemoveInvitee: createAction(routes.meetings.askRemoveInvitee, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        let removable = joinedAt(meeting, context.params.id)
        if (meeting.state !== 'voting' || removable === undefined) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, {
          email: removable.email,
          inviteeId: removable.id,
          kind: 'remove',
          name: removable.name,
        })
      },
    }),

    removeInvitee: createAction(routes.meetings.removeInvitee, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        let removable = joinedAt(meeting, context.params.id)
        if (removable === undefined) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        let result = await meetings.removeJoined({
          at: now(),
          inviteeId: removable.id,
          key: meeting.key,
        })
        if (result !== 'removed') {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return backToMeeting(
          context,
          meeting.key,
          removedMessage(removable.name ?? removable.email),
        )
      },
    }),
  }
}
