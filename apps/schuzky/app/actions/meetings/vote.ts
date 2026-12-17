import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { MeetingStore } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'
import { readBallot } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { checkGuestName } from './guest-name.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { Viewer } from './meeting-page.tsx'
import type { RenderMeeting } from './render-meeting.tsx'
import { changedMessage, votedMessage } from './vote-text.ts'

/** An invitee's vote (`13a`) and the organiser's own form for it (`14a`). */
export function createVoteActions({
  meetings,
  renderMeeting,
  viewerFor,
}: {
  meetings: Pick<MeetingStore, 'vote'>
  renderMeeting: RenderMeeting
  viewerFor: MeetingAccess['viewerFor']
}) {
  return {
    vote: createAction(routes.meetings.vote, {
      async handler(context) {
        let found = await viewerFor(context, context.params.key)
        if (found instanceof Response) return found
        if (found.viewer === null) return new Response('Forbidden', { status: 403 })
        let { invitee, meeting, viewer } = found

        let data = context.get(FormData)
        let ballot = readBallot(
          data,
          meeting.slots.map((slot) => slot.id),
        )
        let name = viewer.kind === 'guest' ? checkGuestName(data.get('name')) : null
        if (!ballot.ok || (name !== null && !name.ok)) {
          let refusedViewer: Viewer =
            viewer.kind === 'guest' && name !== null
              ? {
                  ...viewer,
                  name: name.value,
                  nameError: name.ok ? undefined : name.error,
                }
              : viewer
          return renderMeeting(
            context,
            { ...found, viewer: refusedViewer },
            { choices: ballot.choices, missing: ballot.ok ? new Set() : ballot.missing },
            { status: 400 },
            undefined,
            true,
          )
        }

        let result = await meetings.vote({
          at: now(),
          choices: ballot.choices,
          inviteeId: invitee.id,
          key: meeting.key,
          name: name?.ok === true ? name.value : undefined,
        })
        if (result !== 'saved') {
          /* The meeting changed or stopped voting while the page stood: drawn again as it is
             now, or refused if the voter is no longer invited. */
          let current = await viewerFor(context, meeting.key)
          if (current instanceof Response) return current
          if (current.viewer === null) return new Response('Forbidden', { status: 403 })
          return renderMeeting(context, current, undefined, { status: 409 })
        }

        let message =
          invitee.votedAt === null
            ? votedMessage(meeting.deadline)
            : changedMessage(meeting.deadline)
        flashToast(context, { message, tone: 'neutral' })
        return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
      },
    }),

    editVote: createAction(routes.meetings.editVote, {
      async handler(context) {
        let found = await viewerFor(context, context.params.key)
        if (found instanceof Response) return found
        let back = redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
        if (found.viewer === null) return back
        let { meeting, viewer } = found
        let isOrganiser = viewer.kind === 'domain' && viewer.user.email === meeting.organiser
        if (!isOrganiser || meeting.state !== 'voting') return back
        return renderMeeting(context, found, undefined, undefined, undefined, true)
      },
    }),
  }
}
