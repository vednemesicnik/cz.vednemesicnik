import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { EmailAddress } from '../email-address/component.tsx'

export type DialogSubjectProps = {
  email: string
  /** The address stands alone while no name is known. */
  name: string | null
}

/* The design system's `.vdm-dialog__subject`: the name in the ink of the dialog's title. */
const subjectStyle = css({
  display: 'flex',
  flexDirection: 'column',
  margin: 0,
  minWidth: 0,
  '& > strong': { color: 'var(--text-primary)', fontWeight: 'var(--font-weight-semibold)' },
})

/** What a question is about, first in its `DialogBody`: the name over the address, as they are. */
export function DialogSubject(handle: Handle<DialogSubjectProps>) {
  return () => {
    let { email, name } = handle.props
    return (
      <p mix={subjectStyle}>
        <strong>{name ?? <EmailAddress email={email} />}</strong>
        {name === null ? null : <EmailAddress email={email} />}
      </p>
    )
  }
}
