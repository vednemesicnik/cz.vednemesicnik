import type { Handle, RemixNode } from 'remix/component'

import { AccountList } from '../account-list/component.tsx'
import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'

export type AccountsSectionProps = {
  /** The cards: the `AppAccountCard` first, then the `MailboxCard`. */
  children?: RemixNode
  /** _Účty ‹aplikace›_, the app's name in the case it takes. */
  title: string
}

/**
 * The section of a Settings page with the accounts the app works with. Its address is `#accounts`,
 * where the banner over the pages and the return from Google lead.
 */
export function AccountsSection(handle: Handle<AccountsSectionProps>) {
  return () => {
    let { children, title } = handle.props
    return (
      <DetailSection id="accounts" titleId="accounts-title">
        <DetailSectionTitle>{title}</DetailSectionTitle>
        <AccountList>{children}</AccountList>
      </DetailSection>
    )
  }
}
