import {
  administratorHint,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { administratorRows } from '@vednemesicnik/server-kit/sign-in/administrator-rows.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AccessAddForm, type AccessKind } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessGroupWho } from '@vednemesicnik/ui/public/access-group-who/component.tsx'
import { AccessHeading } from '@vednemesicnik/ui/public/access-heading/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AdministratorRow } from '@vednemesicnik/ui/public/administrator-row/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { SettingsListHead } from '@vednemesicnik/ui/public/settings-list-head/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { unknownGroupMark } from '@vednemesicnik/ui/public/unknown-group-mark.ts'
import type { Handle } from 'remix/component'

import type { AccessGroup } from '../../../data/access-groups.server.ts'
import { routes } from '../../../routes.ts'

/** What the add form was sent with, when the server refused it. */
export type AddForm = { error: string; kind: AccessKind; value: string }

export type AccessSectionProps = {
  addForm?: AddForm
  administrators: readonly Administrator[]
  /** Without the `@`. */
  domain: string
  groups: readonly AccessGroup[]
  /** The address of the person who looks. */
  self: string
}

const NO_GROUP = tied`Zatím žádná. Dokud nějakou nepřidáte, nemůže s fakturami pracovat nikdo, ani správce.`

/** Under a group that is no longer on the domain: what to do, and what it means here. */
function unknownGroupNote(email: string): string {
  return tied`${unknownGroupMessage(email)} Přes tuto skupinu teď nikdo nemá přístup k fakturám.`
}

/** A listed group with its removal, and the note `UnknownGroupsCheck` shows once it is needed. */
function GroupRow(handle: Handle<{ group: AccessGroup }>) {
  return () => {
    let { email, id, name } = handle.props.group
    return (
      <AccessRow data-rmx-key={id}>
        <AccessGroupWho email={email} name={name} />
        <AccessEnd>
          <SettingsAction
            href={routes.settings.access.askRemoveGroup.href({ id })}
            thing={`skupinu ${name ?? email}`}
            tone="danger"
          >
            Odebrat
          </SettingsAction>
        </AccessEnd>
        <AccessNote {...unknownGroupMark(email)}>
          <Callout tone="warning">
            <p style={{ margin: 0 }}>{unknownGroupNote(email)}</p>
          </Callout>
        </AccessNote>
      </AccessRow>
    )
  }
}

/**
 * _Přístup_ (`9a`): the groups whose members work with invoices, the administrators, and one form
 * that adds to either.
 */
export function AccessSection(handle: Handle<AccessSectionProps>) {
  return () => {
    let { addForm, administrators, domain, groups, self } = handle.props
    let administratorList = administratorRows(administrators, {
      removeHref: (id) => routes.settings.access.askRemoveAdministrator.href({ id }),
      self,
    })

    return (
      <DetailSection titleId="access-title">
        <DetailSectionTitle>Přístup</DetailSectionTitle>
        <SettingsListHead>
          <AccessHeading>Skupiny Google</AccessHeading>
          <AccessLead>
            {tied`Členové těchto skupin mohou pracovat s fakturami a odběrateli. Kdo ve skupině je, mění správce domény. Členství se ověřuje při přihlášení. Dokud je člověk přihlášený, ověřuje se každých 10 minut.`}
          </AccessLead>
        </SettingsListHead>
        {groups.length === 0 ? (
          <EmptyState>
            <EmptyStateText>{NO_GROUP}</EmptyStateText>
          </EmptyState>
        ) : (
          <AccessList>
            {groups.map((group) => (
              <GroupRow group={group} />
            ))}
          </AccessList>
        )}
        <SettingsListHead>
          <AccessHeading>Správci</AccessHeading>
          <AccessLead>
            {tied`Správci mění Nastavení. S fakturami a odběrateli mohou pracovat, pokud jsou členy některé z výše uvedených skupin.`}
          </AccessLead>
        </SettingsListHead>
        <AccessList>
          {administratorList.map((administrator) => (
            <AdministratorRow {...administrator} />
          ))}
        </AccessList>
        <AccessAddForm
          accountHint={administratorHint(domain)}
          action={routes.settings.access.add.href()}
          domain={domain}
          error={addForm?.error}
          // Without a group nobody works with invoices, so a group is what is added first.
          kind={addForm?.kind ?? (groups.length === 0 ? 'group' : 'account')}
          value={addForm?.value}
        />
      </DetailSection>
    )
  }
}
