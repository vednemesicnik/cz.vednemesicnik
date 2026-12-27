import type { Handle } from 'remix/component'

import { AccessAddForm } from '../access-add-form/component.tsx'
import { AccessLead } from '../public/access-lead/component.tsx'
import { AccessList } from '../public/access-list/component.tsx'
import {
  AdministratorRow,
  type AdministratorRowProps,
} from '../public/administrator-row/component.tsx'
import { DetailSection } from '../public/detail-section/component.tsx'
import { DetailSectionTitle } from '../public/detail-section-title/component.tsx'

export type AdministratorsSectionProps = {
  /** The hint under the field that adds one. */
  accountHint: string
  /** Where the form that adds one posts `email`. */
  addAction: string
  administrators: readonly AdministratorRowProps[]
  /** Without the `@`. */
  domain: string
  /** What an administrator may do in the app. */
  lead: string
  /** What the form was sent with and why the server refused it. */
  refused?: { error: string; value: string }
}

/**
 * The section _Správci_ of a Settings page whose app names its administrators one by one: who they
 * are, and the form that adds one.
 */
export function AdministratorsSection(handle: Handle<AdministratorsSectionProps>) {
  return () => {
    let { accountHint, addAction, administrators, domain, lead, refused } = handle.props
    return (
      <DetailSection titleId="admins-title">
        <DetailSectionTitle>Správci</DetailSectionTitle>
        <AccessLead>{lead}</AccessLead>
        <AccessList>
          {administrators.map((administrator) => (
            <AdministratorRow {...administrator} />
          ))}
        </AccessList>
        <AccessAddForm
          accountHint={accountHint}
          action={addAction}
          domain={domain}
          error={refused?.error}
          isAccountOnly
          value={refused?.value}
        />
      </DetailSection>
    )
  }
}
