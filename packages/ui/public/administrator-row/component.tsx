import type { Handle, RemixNode } from 'remix/component'

import { AccessEnd } from '../access-end/component.tsx'
import { AccessMeta } from '../access-meta/component.tsx'
import { AccessName } from '../access-name/component.tsx'
import { AccessRow } from '../access-row/component.tsx'
import { AccessText } from '../access-text/component.tsx'
import { AccessWho } from '../access-who/component.tsx'
import { AccessYou } from '../access-you/component.tsx'
import { Avatar } from '../avatar/component.tsx'
import { ButtonLink } from '../button-link/component.tsx'
import { EmailAddress } from '../email-address/component.tsx'

export type AdministratorRowProps = {
  /** Who added them, by name or else by address; `null` for the first, whom nobody added. */
  addedBy: string | null
  /** The day they were added, as the app writes a date. */
  addedOn: string
  /** The name Google gave; `null` for one who has not signed in. */
  displayName: string | null
  email: string
  /** The row of the person who looks. */
  isSelf: boolean
  /** Where _Odebrat_ asks; without it the row has none, as one's own and the last one's. */
  removeHref?: string
}

/**
 * One administrator in the `AccessList` of a Settings: the name over the address and who added
 * them.
 */
export function AdministratorRow(handle: Handle<AdministratorRowProps>) {
  return () => {
    let { addedBy, addedOn, displayName, email, isSelf, removeHref } = handle.props
    let name: RemixNode = displayName ?? <EmailAddress email={email} />

    return (
      <AccessRow>
        <AccessWho>
          <Avatar name={displayName ?? email} size={32} />
          <AccessText>
            <AccessName>
              {name}
              {isSelf ? <AccessYou /> : null}
            </AccessName>
            <AccessMeta>
              {displayName === null ? null : (
                <>
                  <EmailAddress email={email} />
                  {' · '}
                </>
              )}
              {addedBy === null
                ? 'První správce'
                : `Oprávnění uděleno ${addedOn} · od účtu ${addedBy}`}
            </AccessMeta>
          </AccessText>
        </AccessWho>
        {removeHref === undefined ? null : (
          <AccessEnd>
            {/* A whole page: `autofocus` on _Zpět_ in the question only takes effect then. */}
            <ButtonLink data-rmx-document href={removeHref} size="sm" tone="danger" variant="ghost">
              Odebrat
            </ButtonLink>
          </AccessEnd>
        )}
      </AccessRow>
    )
  }
}
