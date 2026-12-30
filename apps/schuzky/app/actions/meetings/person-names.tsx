import type { Handle } from 'remix/component'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'

import type { NamedPerson } from '../../domain/votes.ts'

/** `A`, `A a B`, `A, B a C`: people joined as Czech joins them, an address where no name is known. */
export function PersonNames(handle: Handle<{ people: readonly NamedPerson[] }>) {
  return () => {
    let { people } = handle.props
    return (
      <>
        {people.map(({ isAddress, name }, index) => (
          <>
            {index === 0 ? null : index === people.length - 1 ? ` a${NBSP}` : ', '}
            {isAddress ? <EmailAddress email={name} /> : name}
          </>
        ))}
      </>
    )
  }
}
