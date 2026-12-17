import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Meeting } from '../../data/meetings.server.ts'
import { ConfirmationSentPage } from './guest-card-page.tsx'
import type { PageContext } from './page-context.ts'
import { sharedHeaders } from './shared-headers.ts'

/** `17e`'s card, with a limit's sentence over it after a refused _Poslat znovu_. */
export function renderSent(
  context: PageContext,
  meeting: Meeting,
  linkKey: string,
  email: string,
  refusal?: string,
  status = 200,
): Response {
  return context.render(
    <ConfirmationSentPage
      email={email}
      linkKey={linkKey}
      meetingKey={meeting.key}
      refusal={refusal}
      title={meeting.title}
      toast={takeToast(context)}
    />,
    { headers: sharedHeaders(), status },
  )
}
