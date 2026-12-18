import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'

import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { GUIDES_TITLE, MISSING_TEXT, MISSING_TITLE } from './guide-words.ts'

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/* The lead follows the title closely, as one block. */
const leadStyle = css({ marginTop: '-12px' })

/**
 * `12e`: a guide that does not exist, was deleted, or is for a group the person is not in. One
 * sentence for the three, so the page never tells that a section's guide exists.
 */
export function MissingGuidePage(handle: Handle<{ person: SignedInPerson }>) {
  return () => (
    <Document title={MISSING_TITLE}>
      <Layout active="guides" person={handle.props.person} title={MISSING_TITLE}>
        <div mix={columnStyle}>
          <ParentLink href={routes.guides.index.href()}>{GUIDES_TITLE}</ParentLink>
          <PageTitle>{MISSING_TITLE}</PageTitle>
          <PageLead mix={leadStyle}>{MISSING_TEXT}</PageLead>
        </div>
      </Layout>
    </Document>
  )
}
