import type { Handle } from 'remix/component'

import { dialogSubjectStyle } from '../dialog-subject-look.ts'
import { EmailAddress } from '../email-address/component.tsx'

export type DialogSubjectProps = {
  email: string
  /** The address stands alone while no name is known. */
  name: string | null
}

/** What a question is about, first in its `DialogBody`: the name over the address, as they are. */
export function DialogSubject(handle: Handle<DialogSubjectProps>) {
  return () => {
    let { email, name } = handle.props
    return (
      <p mix={dialogSubjectStyle}>
        <strong>{name ?? <EmailAddress email={email} />}</strong>
        {name === null ? null : <EmailAddress email={email} />}
      </p>
    )
  }
}
