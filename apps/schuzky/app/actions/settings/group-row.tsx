import type { Handle, RemixNode } from 'remix/component'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessGroupIcon } from '@vednemesicnik/ui/public/access-group-icon/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'

export type GroupRowProps = {
  /** The row's _Odebrat_. */
  children: RemixNode
  group: { email: string; name: string | null }
}

/** A Google group in a list of Settings (`16a`): its name over its address, or its address alone. */
export function GroupRow(handle: Handle<GroupRowProps>) {
  return () => {
    let { children, group } = handle.props
    let address = <EmailAddress email={group.email} />

    return (
      <AccessRow>
        <AccessWho>
          <AccessGroupIcon />
          <AccessText>
            <AccessName>{group.name ?? address}</AccessName>
            {group.name === null ? null : <AccessMeta>{address}</AccessMeta>}
          </AccessText>
        </AccessWho>
        <AccessEnd>{children}</AccessEnd>
      </AccessRow>
    )
  }
}
