import type { Handle } from 'remix/component'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessGroupIcon } from '@vednemesicnik/ui/public/access-group-icon/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'

import type { RequestKind } from '../../../domain/request-kinds.ts'
import { routes } from '../../../routes.ts'
import { deciderLine, NO_GROUP_LINE, unknownGroupNote } from './settings-words.ts'

export type KindRowProps = {
  /** _Upravit_ is offered: the deployment names the membership service. */
  canEdit: boolean
  /** The kind's group, or `null` for none. */
  group: string | null
  /** The membership service does not know the group. */
  isUnknownGroup: boolean
  kind: RequestKind
}

/**
 * `20f`: one kind of request, named as its queue, over its group's address and who else decides
 * it, with _Upravit_ at the end. A group the service does not know has its note under the row.
 */
export function KindRow(handle: Handle<KindRowProps>) {
  return () => {
    let { canEdit, group, isUnknownGroup, kind } = handle.props
    let decider = deciderLine(kind, group !== null)

    return (
      <AccessRow>
        <AccessWho>
          <AccessGroupIcon />
          <AccessText>
            <AccessName>{kind.queueLabel}</AccessName>
            <AccessMeta>
              {group === null ? NO_GROUP_LINE : <EmailAddress email={group} />}
            </AccessMeta>
            {decider === null ? null : <AccessMeta>{decider}</AccessMeta>}
          </AccessText>
        </AccessWho>
        {canEdit ? (
          <AccessEnd>
            {/* A whole page: the dialog's `autofocus` only takes effect when a document loads. */}
            <ButtonLink
              data-rmx-document
              href={routes.admin.settings.askGroup.href({ kind: kind.id })}
              size="sm"
              variant="ghost"
            >
              Upravit
            </ButtonLink>
          </AccessEnd>
        ) : null}
        {isUnknownGroup && group !== null ? (
          <AccessNote>
            <Callout tone="warning">{unknownGroupNote(kind, group)}</Callout>
          </AccessNote>
        ) : null}
      </AccessRow>
    )
  }
}
