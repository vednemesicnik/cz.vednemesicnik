import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { RequestStatus } from '../../accounts/request-status.server.ts'
import { calendarDay } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { AccountNudge } from './public/account-nudge.tsx'

export type AccountPromptProps = {
  /** The guest's own address, the contact one of their request. */
  email: string
  /** The guest put the nudge away at this meeting. */
  isDismissed: boolean
  meetingKey: string
  request: RequestStatus
  /** Where Žádosti is reached. */
  zadostiOrigin: string
}

/**
 * The state of the guest's request while one waits (`13d`), in the words Žádosti itself says it, or
 * the nudge to ask for an account (`13b`) until they put it away. An Žádosti that did not answer
 * leaves the nudge. The link names only the app the guest comes from.
 */
export function AccountPrompt(handle: Handle<AccountPromptProps>) {
  return () => {
    let { email, isDismissed, meetingKey, request, zadostiOrigin } = handle.props
    if (request.kind === 'pending') {
      return (
        <Callout tone="info">
          Žádost s kontaktním e-mailem <EmailAddress email={email} />{' '}
          {tied`čeká na vyřízení od ${calendarDay(request.since)}.`}
        </Callout>
      )
    }
    if (isDismissed) return null
    return (
      <AccountNudge
        askHref={`${zadostiOrigin}/form/account?from=schuzky`}
        csrfToken={getCsrfToken(getContext())}
        dismissHref={routes.meetings.dismissAccountPrompt.href({ key: meetingKey })}
      />
    )
  }
}
