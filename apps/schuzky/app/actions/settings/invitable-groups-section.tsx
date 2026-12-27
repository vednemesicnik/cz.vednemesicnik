import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import type { AccountView } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { AccessGroupWho } from '@vednemesicnik/ui/public/access-group-who/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldRowEnd } from '@vednemesicnik/ui/public/field-row-end/component.tsx'
import { FieldRow } from '@vednemesicnik/ui/public/field-row/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'

import type { InvitableGroup } from '../../data/invitable-groups.server.ts'
import {
  addNeedsAccountText,
  CHECKING_GROUP,
  type GroupRefusal,
  INVITABLE_LEAD,
  invitableHint,
  NO_INVITABLE_GROUP,
} from '../../domain/invitable-group.ts'
import { routes } from '../../routes.ts'

/** What the form was sent with, when the server refused it (`16g`). */
export type RefusedInvitableGroup = { refusal: GroupRefusal; value: string }

/** The section's id, where adding and removing lead back to. */
export const INVITABLE_GROUPS_ID = 'invitable-groups'

const noteTextStyle = css({ margin: 0 })

/**
 * _Odebrat_ without a question: what was invited through the group stays, and adding it again takes
 * one address (`16b`). A whole page loads (`data-rmx-document`), so that the way back ends at this
 * part; within the page, the client runtime would scroll to the top.
 */
function RemoveGroupForm(handle: Handle<{ group: InvitableGroup }>) {
  return () => {
    let { group } = handle.props
    return (
      <form
        action={routes.settings.invitableGroups.remove.href({ id: String(group.id) })}
        data-rmx-document
        method="post"
      >
        <CsrfField />
        <Button
          aria-label={`Odebrat skupinu ${group.name ?? group.email}`}
          size="sm"
          tone="danger"
          type="submit"
          variant="ghost"
        >
          Odebrat
        </Button>
      </form>
    )
  }
}

/**
 * The form. It loads a whole page (`data-rmx-document`): `autofocus` on a refused field only takes
 * effect when a document loads.
 */
function AddGroupForm(handle: Handle<{ domain: string; refused?: RefusedInvitableGroup }>) {
  let noteId = `invitable-group-note-${handle.id}`

  return () => {
    let { domain, refused } = handle.props
    let note = refused?.refusal.note

    return (
      <>
        <form
          action={routes.settings.invitableGroups.add.href()}
          data-rmx-document
          method="post"
          noValidate
        >
          <CsrfField />
          <FieldRow>
            <Field
              describedBy={note === undefined ? undefined : noteId}
              error={refused?.refusal.error}
              hint={invitableHint(domain)}
            >
              <FieldLabel>Adresa skupiny</FieldLabel>
              <FieldInput
                autocapitalize="none"
                autocomplete="off"
                autocorrect="off"
                // A refused address gets the focus back, so it is the next thing typed into.
                autofocus={refused === undefined ? undefined : true}
                name="email"
                placeholder={`skupina@${domain}`}
                spellcheck={false}
                type="email"
                value={refused?.value ?? ''}
              />
            </Field>
            <FieldRowEnd>
              <PendingSubmit
                isLabelKept
                label="Přidat"
                pendingLabel={CHECKING_GROUP}
                size="md"
                variant="outline"
              />
            </FieldRowEnd>
          </FieldRow>
        </form>
        {note === undefined ? null : (
          <div id={noteId}>
            <Callout tone="info">
              <CalloutTitle>{note.title}</CalloutTitle>
              <p mix={noteTextStyle}>{note.text}</p>
            </Callout>
          </div>
        )}
      </>
    )
  }
}

export type InvitableGroupsSectionProps = {
  account: Pick<AccountView, 'expectedEmail' | 'status'>
  /** Without the `@`. */
  domain: string
  groups: readonly InvitableGroup[]
  refused?: RefusedInvitableGroup
}

/**
 * _Skupiny k pozvání_ (`16a`): the groups the invitee search offers. Without a connected account no
 * group can be checked, so a sentence stands in the form's place, while the rows keep _Odebrat_,
 * which asks Google nothing (`16f`). A form refused because the account was disconnected meanwhile
 * still shows what was typed (`16g`).
 */
export function InvitableGroupsSection(handle: Handle<InvitableGroupsSectionProps>) {
  return () => {
    let { account, domain, groups, refused } = handle.props
    let canAdd = account.status === 'connected' || refused !== undefined

    return (
      <DetailSection id={INVITABLE_GROUPS_ID} titleId="invitable-groups-title">
        <DetailSectionTitle>Skupiny k pozvání</DetailSectionTitle>
        <AccessLead>{INVITABLE_LEAD}</AccessLead>
        {groups.length === 0 ? (
          <EmptyState>
            <EmptyStateText>{NO_INVITABLE_GROUP}</EmptyStateText>
          </EmptyState>
        ) : (
          <AccessList>
            {groups.map((group) => (
              <AccessRow>
                <AccessGroupWho email={group.email} name={group.name} />
                <AccessEnd>
                  <RemoveGroupForm group={group} />
                </AccessEnd>
              </AccessRow>
            ))}
          </AccessList>
        )}
        {canAdd ? (
          <AddGroupForm domain={domain} refused={refused} />
        ) : (
          <EmptyState>
            <EmptyStateText>{addNeedsAccountText(account.expectedEmail)}</EmptyStateText>
          </EmptyState>
        )}
      </DetailSection>
    )
  }
}
