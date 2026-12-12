import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { OpenLinkStore } from '../../data/open-links.server.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { afterChange, replacingOf } from './open-link-change.ts'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'
import type { RenderMeeting } from './render-meeting.tsx'

/** The open link turned off (`17b`): the dialog and its write. */
export function createTurnOffOpenLinkActions({
  openLinks,
  organisedAt,
  renderMeeting,
}: {
  openLinks: Pick<OpenLinkStore, 'turnOff'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askSharedOff: createAction(routes.meetings.askSharedOff, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (meeting.state !== 'voting' || meeting.openLink === null) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, {
          kind: 'off',
          replacing: meeting.openLink.id,
        })
      },
    }),

    sharedOff: createAction(routes.meetings.sharedOff, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (meeting.state !== 'voting') {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        let result = await openLinks.turnOff({
          at: now(),
          meetingKey: meeting.key,
          replacing: replacingOf(context.get(FormData)),
        })
        return afterChange(context, meeting.key, result, OPEN_LINK_MESSAGES.off, false)
      },
    }),
  }
}
