import type { Handle } from 'remix/component'
import { CalloutActionsForm } from '@vednemesicnik/ui/callout-actions-form/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { SENDING_MAIL } from './decision-words.ts'

/**
 * `20p`, `22h`: the decision stands, its e-mail has not gone. It stays on every visit until the
 * mail service takes it; _Poslat znovu_ sends the same e-mail with the same key, and waits as the
 * dialogs' submits do.
 */
export function UnsentCallout(handle: Handle<{ requestId: string; title: string }>) {
  return () => {
    let { requestId, title } = handle.props
    return (
      <Callout tone="error">
        <CalloutTitle>{title}</CalloutTitle>
        <span>{tied`Rozhodnutí platí.`}</span>
        <CalloutActionsForm action={routes.admin.requests.resendMail.href({ id: requestId })}>
          <PendingSubmit label="Poslat znovu" pendingLabel={SENDING_MAIL} variant="outline" />
        </CalloutActionsForm>
      </Callout>
    )
  }
}
