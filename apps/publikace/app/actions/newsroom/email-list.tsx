import type { Handle } from 'remix/component'

import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'

/** A person's addresses in one line, each breaking where an address may. */
export function EmailList(handle: Handle<{ emails: readonly string[] }>) {
  return () =>
    handle.props.emails.map((email, index) => (
      <>
        {index === 0 ? null : ', '}
        <EmailAddress email={email} />
      </>
    ))
}
