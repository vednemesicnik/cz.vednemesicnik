import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { OpenLinkStore } from '../../data/open-links.server.ts'
import { FIELDS } from '../../domain/meeting-form.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { backToMeeting } from './open-link-change.ts'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'
import type { RenderMeeting } from './render-meeting.tsx'

/** _Zapnout otevřený odkaz_ (`17a`): the dialog and its write. */
export function createTurnOnOpenLinkActions({
  openLinks,
  organisedAt,
  renderMeeting,
}: {
  openLinks: Pick<OpenLinkStore, 'open'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askSharedOn: createAction(routes.meetings.askSharedOn, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (meeting.state !== 'voting' || meeting.openLink !== null) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, {
          areVotesVisible: meeting.areVotesVisible,
          hasVotes: meeting.invitees.some((each) => each.votedAt !== null),
          kind: 'on',
        })
      },
    }),

    sharedOn: createAction(routes.meetings.sharedOn, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (meeting.state !== 'voting') {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        /* The dialog offers the votes' choice only while they are visible (`17a`). */
        let data = context.get(FormData)
        let result = await openLinks.open({
          areVotesVisible: meeting.areVotesVisible ? data.has(FIELDS.areVotesVisible) : undefined,
          at: now(),
          meetingKey: meeting.key,
        })
        return backToMeeting(
          context,
          meeting.key,
          OPEN_LINK_MESSAGES.on,
          result.status === 'opened',
        )
      },
    }),
  }
}
