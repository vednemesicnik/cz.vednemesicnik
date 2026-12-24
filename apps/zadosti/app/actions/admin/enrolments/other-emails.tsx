import type { Handle } from 'remix/component'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** Somebody's addresses besides the applicant's, by which an editor knows them. */
export function OtherEmails(handle: Handle<{ emails: readonly string[] }>) {
  return () => {
    let { emails } = handle.props
    return (
      <>
        {emails.length === 1 ? tied`Další e-mail: ` : tied`Další e-maily: `}
        {emails.map((email, index) => (
          <>
            {index === 0 ? null : ', '}
            <EmailAddress email={email} />
          </>
        ))}
      </>
    )
  }
}
