import type { Handle } from 'remix/component'
import { AccessGroupWho } from '@vednemesicnik/ui/public/access-group-who/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'

import type { RequestKind } from '../../../domain/request-kinds.ts'
import { routes } from '../../../routes.ts'
import { deciderLine, editedGroup, NO_GROUP_LINE, unknownGroupNote } from './settings-words.ts'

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
    let deciderMeta = decider === null ? null : <AccessMeta>{decider}</AccessMeta>

    return (
      <AccessRow>
        {group === null ? (
          <AccessGroupWho email={null} name={kind.queueLabel}>
            <AccessMeta>{NO_GROUP_LINE}</AccessMeta>
            {deciderMeta}
          </AccessGroupWho>
        ) : (
          <AccessGroupWho email={group} name={kind.queueLabel}>
            {deciderMeta}
          </AccessGroupWho>
        )}
        {canEdit ? (
          <AccessEnd>
            <SettingsAction
              href={routes.admin.settings.askGroup.href({ kind: kind.id })}
              thing={editedGroup(kind)}
            >
              Upravit
            </SettingsAction>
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
