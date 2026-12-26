import type { Handle } from 'remix/component'
import { CalloutActionsForm } from '@vednemesicnik/ui/callout-actions-form/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'

import { routes } from '../../../routes.ts'
import { SENDING_MAIL } from './decision-words.ts'
import { type OpenedRequest, requestHref } from './queue-view.ts'

/**
 * `20p`, `22h`, `23h`: the decision stands, its e-mail has not gone. It stays on every visit until the
 * mail service takes it; _Poslat znovu_ sends the same e-mail with the same key, and waits as the
 * dialogs' submits do.
 */
export function UnsentCallout(
  handle: Handle<{ opened: OpenedRequest; text: string; title: string }>,
) {
  return () => {
    let { opened, text, title } = handle.props
    return (
      <Callout tone="error">
        <CalloutTitle>{title}</CalloutTitle>
        <span>{text}</span>
        <CalloutActionsForm action={requestHref(opened, routes.admin.requests.resendMail)}>
          <PendingSubmit label="Poslat znovu" pendingLabel={SENDING_MAIL} variant="outline" />
        </CalloutActionsForm>
      </Callout>
    )
  }
}
