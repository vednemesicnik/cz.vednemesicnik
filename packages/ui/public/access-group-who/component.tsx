import type { Handle, RemixNode } from 'remix/component'

import { AccessGroupIcon } from '../access-group-icon/component.tsx'
import { AccessMeta } from '../access-meta/component.tsx'
import { AccessName } from '../access-name/component.tsx'
import { AccessText } from '../access-text/component.tsx'
import { AccessWho } from '../access-who/component.tsx'
import { EmailAddress } from '../email-address/component.tsx'

export type AccessGroupWhoProps = {
  /** Further `AccessMeta` lines under the address. */
  children?: RemixNode
  /** Where the name leads, for a group's thing with a page of its own. */
  href?: string
} & (
  | {
      email: string
      /** The group's name or its thing's; the address stands in its place while none is known. */
      name: string | null
    }
  | {
      /** The thing has no group; a line among the children says so. */
      email: null
      name: string
    }
)

/**
 * Who an `AccessRow` of a Google group is about: the group's icon beside its name over its address.
 * The row's `AccessEnd` and `AccessNote` follow it.
 */
export function AccessGroupWho(handle: Handle<AccessGroupWhoProps>) {
  return () => {
    let { children, email, href, name } = handle.props
    let address = email === null ? null : <EmailAddress email={email} />

    return (
      <AccessWho>
        <AccessGroupIcon />
        <AccessText>
          <AccessName href={href}>{name ?? address}</AccessName>
          {name === null || address === null ? null : <AccessMeta>{address}</AccessMeta>}
          {children}
        </AccessText>
      </AccessWho>
    )
  }
}
