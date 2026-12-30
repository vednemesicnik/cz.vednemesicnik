import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { AccessLead } from '../access-lead/component.tsx'
import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionActions } from '../detail-section-actions/component.tsx'
import { DetailSectionHead } from '../detail-section-head/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { Link } from '../link/component.tsx'

export type LinkedSectionProps = {
  /** What stands on the page behind the link, in a sentence. */
  children?: RemixNode
  href: string
  linkLabel: string
  title: string
}

const linkStyle = css({ fontSize: '14px' })

/** A section of a Settings page whose content has a page of its own: a sentence, and the way there. */
export function LinkedSection(handle: Handle<LinkedSectionProps>) {
  return () => {
    let { children, href, linkLabel, title } = handle.props
    return (
      <DetailSection>
        <DetailSectionHead>
          <DetailSectionTitle>{title}</DetailSectionTitle>
          <DetailSectionActions>
            <Link href={href} mix={linkStyle}>
              {linkLabel}
            </Link>
          </DetailSectionActions>
        </DetailSectionHead>
        <AccessLead>{children}</AccessLead>
      </DetailSection>
    )
  }
}
