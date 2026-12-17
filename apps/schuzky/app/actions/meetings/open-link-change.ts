import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { ChangeResult } from '../../data/open-links.server.ts'
import { routes } from '../../routes.ts'
import { REPLACING_FIELD } from './open-link-dialog.tsx'
import { flashOpenLinkFresh } from './open-link-fresh.ts'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'
import type { PageContext } from './page-context.ts'

/** The link a dialog showed, as its form sent it; `''` names none. */
export function replacingOf(data: FormData): string {
  let value = data.get(REPLACING_FIELD)
  return isRowId(value) ? value : ''
}

/** Back to the meeting, where the toast says what the open link's write did. */
export function backToMeeting(
  context: PageContext,
  key: string,
  message: string,
  isFresh = false,
): Response {
  flashToast(context, { message, tone: 'neutral' })
  if (isFresh) flashOpenLinkFresh(context, key)
  return redirect(routes.meetings.show.href({ key }), 303)
}

/** What `17b`'s dialogs did, as the page after them says it. */
export function afterChange(
  context: PageContext,
  key: string,
  result: ChangeResult,
  done: string,
  isDoneFresh: boolean,
): Response {
  switch (result) {
    case 'done':
      return backToMeeting(context, key, done, isDoneFresh)
    case 'changed':
      return backToMeeting(context, key, OPEN_LINK_MESSAGES.changed, true)
    case 'off':
      return backToMeeting(context, key, OPEN_LINK_MESSAGES.alreadyOff)
  }
}
