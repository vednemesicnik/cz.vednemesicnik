import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { FIELDS } from '../../domain/meeting-form.ts'
import { now, pragueDate, untilDay } from '../../domain/time.ts'
import { checkExtension, lastExtensionDay } from '../../domain/voting-extension.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { PageContext } from './page-context.ts'
import type { RenderMeeting } from './render-meeting.tsx'

/** `14i`'s refusal when the meeting moved on meanwhile: the page shows how it stands now. */
function extendRefused(context: PageContext, meeting: Meeting): Response {
  let message =
    meeting.state === 'voting'
      ? tied`Hlasování už běží do ${untilDay(meeting.deadline)}. Prodloužení se neuložilo.`
      : tied`Schůzka už nečeká na výběr termínu. Prodloužení se neuložilo.`
  flashToast(context, { message, tone: 'error' })
  return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
}

/** _Prodloužit hlasování_ (`14i`): the dialog and what it sends. */
export function createExtendActions({
  meetings,
  organisedAt,
  renderMeeting,
}: {
  meetings: Pick<MeetingStore, 'extend' | 'find'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askExtend: createAction(routes.meetings.askExtend, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        let today = pragueDate(now())
        let lastDay = lastExtensionDay(meeting.slots, today)
        if (meeting.state !== 'pick' || lastDay === null) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, {
          kind: 'extend',
          lastDay,
          today,
          value: '',
        })
      },
    }),

    extend: createAction(routes.meetings.extend, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        let at = now()
        let today = pragueDate(at)
        let lastDay = lastExtensionDay(meeting.slots, today)
        if (meeting.state === 'pick' && lastDay === null) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        if (meeting.state !== 'pick' || lastDay === null) return extendRefused(context, meeting)
        let value = context.get(FormData).get(FIELDS.deadline)
        let checked = checkExtension(typeof value === 'string' ? value : '', meeting.slots, today)
        if (!checked.ok) {
          return renderMeeting(
            context,
            found,
            undefined,
            { status: 400 },
            {
              error: checked.error,
              kind: 'extend',
              lastDay,
              today,
              value: typeof value === 'string' ? value : '',
            },
          )
        }
        let result = await meetings.extend({ at, deadline: checked.deadline, key: meeting.key })
        if (result !== 'extended') {
          let current = await meetings.find(meeting.key, at)
          return extendRefused(context, current ?? meeting)
        }
        flashToast(context, {
          message: tied`Hlasování je prodloužené do ${untilDay(checked.deadline)}.`,
          tone: 'neutral',
        })
        return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
      },
    }),
  }
}
