import type { Handle } from 'remix/component'

import { EmailAddress } from '../email-address/component.tsx'

/** A person by name, with the address where the name alone does not tell who it is, or by address. */
export type PersonNameProps = { email: string | null; name: string } | { email: string; name: null }

/** Who did something, within a line: _Jan Novák_ or _Jan Novák, jan.novak@vednemesicnik.test_. */
export function PersonName(handle: Handle<PersonNameProps>) {
  return () => {
    let { email, name } = handle.props
    if (email === null) return name
    return (
      <>
        {name === null ? null : `${name}, `}
        <EmailAddress email={email} />
      </>
    )
  }
}
