import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { hasSignInExpired, signInRedirect } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.server.ts'
import type { ReadCalendar } from './calendar-reading.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { LinkSentPage } from './guest-card-page.tsx'
import { takeLinkSent } from './link-sent.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { RenderChoice } from './render-choice.tsx'
import type { RenderMeeting } from './render-meeting.tsx'

/** A meeting's page (`/m/{key}`), or the card in place of it (`10c`). */
export function createShowAction({
  readCalendar,
  renderChoice,
  renderMeeting,
  viewerFor,
}: {
  readCalendar: ReadCalendar
  renderChoice: RenderChoice
  renderMeeting: RenderMeeting
  viewerFor: MeetingAccess['viewerFor']
}) {
  return createAction(routes.meetings.show, {
    async handler(context) {
      let found = await viewerFor(context, context.params.key)
      if (found instanceof Response) return found
      /* Google is asked only for somebody the meeting invites, never for a passer-by. */
      if (found.viewer !== null) {
        let read = await readCalendar(found.meeting.key)
        let isOrganiser =
          found.viewer.kind === 'domain' && found.viewer.user.email === found.meeting.organiser
        if (read.isResolved && isOrganiser) {
          flashToast(context, { message: CONFIRM_MESSAGES.confirmed, tone: 'neutral' })
          return redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
        }
        if (read.isChanged) {
          found = await viewerFor(context, context.params.key)
          if (found instanceof Response) return found
        }
      }
      if (found.viewer === null) {
        let sentTo = takeLinkSent(context, found.meeting.key)
        if (sentTo !== null) {
          return context.render(<LinkSentPage email={sentTo} meetingKey={found.meeting.key} />)
        }
        /* A browser whose sign-in ran out is told so once, on the sign-in page. */
        if (await hasSignInExpired(context)) return signInRedirect(context)
        return renderChoice(context, found.meeting.key)
      }
      return renderMeeting(context, found)
    },
  })
}
