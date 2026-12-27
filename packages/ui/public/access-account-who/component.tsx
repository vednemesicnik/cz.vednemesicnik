import type { Handle, RemixNode } from 'remix/component'

import { AccessMeta } from '../access-meta/component.tsx'
import { AccessName } from '../access-name/component.tsx'
import { AccessText } from '../access-text/component.tsx'
import { AccessWho } from '../access-who/component.tsx'
import { AccessYou } from '../access-you/component.tsx'
import { Avatar } from '../avatar/component.tsx'
import { EmailAddress } from '../email-address/component.tsx'

export type AccessAccountWhoProps = {
  /** What the row says of the account, after its address on the same line. */
  children?: RemixNode
  email: string
  /** The row of the person who looks. */
  isSelf: boolean
  /** The name Google gave; the address stands in its place until the first sign-in. */
  name: string | null
}

/**
 * Who an `AccessRow` of a named account is about: an avatar beside the name over the address. The
 * row's `AccessEnd` follows it.
 */
export function AccessAccountWho(handle: Handle<AccessAccountWhoProps>) {
  return () => {
    let { children, email, isSelf, name } = handle.props
    let address = <EmailAddress email={email} />
    let hasText = children !== undefined && children !== null

    return (
      <AccessWho>
        <Avatar name={name ?? email} size={32} />
        <AccessText>
          <AccessName>
            {name ?? address}
            {isSelf ? <AccessYou /> : null}
          </AccessName>
          {name === null && !hasText ? null : (
            <AccessMeta>
              {name === null ? null : address}
              {name !== null && hasText ? ' · ' : null}
              {children}
            </AccessMeta>
          )}
        </AccessText>
      </AccessWho>
    )
  }
}
