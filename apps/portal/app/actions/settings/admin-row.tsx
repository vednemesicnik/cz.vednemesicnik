import type { Handle, RemixNode } from 'remix/component'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { AccessYou } from '@vednemesicnik/ui/public/access-you/component.tsx'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'

import type { Administrator } from '../../data/administrators.server.ts'
import { calendarDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'

export type AdminRowProps = {
  administrator: Administrator
  /** Only one administrator: their row has no _Odebrat_ either. */
  isLast: boolean
  isSelf: boolean
}

/** Who added the administrator and when; the first came with the deployment, from nobody. */
function addedLine(administrator: Administrator): string {
  if (administrator.addedBy === null) return 'První správce'
  let by = administrator.addedByName ?? administrator.addedBy
  return `Oprávnění uděleno ${calendarDate(administrator.addedAt)} · od účtu ${by}`
}

/**
 * `20a`, _Správci_, as Schůzky's: one administrator, the name over the address and who added them.
 * One's own row and the last administrator's have no _Odebrat_.
 */
export function AdminRow(handle: Handle<AdminRowProps>) {
  return () => {
    let { administrator, isLast, isSelf } = handle.props
    let { displayName, email } = administrator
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
              {addedLine(administrator)}
            </AccessMeta>
          </AccessText>
        </AccessWho>
        {isSelf || isLast ? null : (
          <AccessEnd>
            {/* A whole page: `autofocus` on _Zpět_ in the question only takes effect then. */}
            <ButtonLink
              data-rmx-document
              href={routes.settings.admins.askRemove.href({ id: String(administrator.id) })}
              size="sm"
              tone="danger"
              variant="ghost"
            >
              Odebrat
            </ButtonLink>
          </AccessEnd>
        )}
      </AccessRow>
    )
  }
}
