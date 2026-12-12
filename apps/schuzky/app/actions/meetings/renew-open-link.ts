import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { OpenLinkStore } from '../../data/open-links.server.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { afterChange, replacingOf } from './open-link-change.ts'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'
import type { RenderMeeting } from './render-meeting.tsx'

/** A new open link in place of the one that holds (`17b`): the dialog and its write. */
export function createRenewOpenLinkActions({
  openLinks,
  organisedAt,
  renderMeeting,
}: {
  openLinks: Pick<OpenLinkStore, 'reissue'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askSharedNew: createAction(routes.meetings.askSharedNew, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (meeting.state !== 'voting' || meeting.openLink === null) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, {
          kind: 'new',
          replacing: meeting.openLink.id,
        })
      },
    }),

    sharedNew: createAction(routes.meetings.sharedNew, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (meeting.state !== 'voting') {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        let result = await openLinks.reissue({
          at: now(),
          meetingKey: meeting.key,
          replacing: replacingOf(context.get(FormData)),
        })
        return afterChange(context, meeting.key, result, OPEN_LINK_MESSAGES.reissued, true)
      },
    }),
  }
}
