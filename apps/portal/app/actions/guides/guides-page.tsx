import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Badge } from '@vednemesicnik/ui/public/badge/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { LinkRow } from '@vednemesicnik/ui/public/link-row/component.tsx'
import { LinkRowActions } from '@vednemesicnik/ui/public/link-row-actions/component.tsx'
import { LinkRowText } from '@vednemesicnik/ui/public/link-row-text/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { GuideSummary } from '../../data/guides.server.ts'
import { calendarDate } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import {
  changedLine,
  GUIDES_TITLE,
  NEW_GUIDE_LABEL,
  NO_GUIDE_YET,
  SHARED_BADGE,
  whoOf,
} from './guide-words.ts'

/** One section of the list, or the shared guides, with the guides the person may read in it. */
export type GuideGroup = {
  guides: readonly GuideSummary[]
  /** The section's id, or `shared`. */
  key: string
  name: string
}

export type GuidesPageProps = {
  /** Whether the person may write a guide anywhere, who then sees _Nový návod_. */
  canWrite: boolean
  /** The groups with a guide, the sections in the overview's order and the shared ones last. */
  groups: readonly GuideGroup[]
  person: SignedInPerson
  toast?: PageToast
}

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/** One guide in the list (`12a`): its title, when and by whom it last changed, and _Sdílený_ on a shared one. */
function GuideRow(handle: Handle<{ guide: GuideSummary }>) {
  return () => {
    let { guide } = handle.props
    return (
      <LinkRow id={`guide-${guide.key}`}>
        <LinkRowText
          description={changedLine(calendarDate(guide.updatedAt), whoOf(guide.updatedBy))}
          href={routes.guides.show.href({ key: guide.key })}
        >
          {guide.title}
        </LinkRowText>
        {guide.sectionId === null ? (
          <LinkRowActions>
            <Badge tone="outline">{SHARED_BADGE}</Badge>
          </LinkRowActions>
        ) : null}
      </LinkRow>
    )
  }
}

/**
 * Návody (`12a`): the guides of the person's sections, in the overview's order, then the shared
 * ones. A group with no guide is left out; with none at all the page says so, and _Nový návod_
 * stands in its head for whoever may write one.
 */
export function GuidesPage(handle: Handle<GuidesPageProps>) {
  return () => {
    let { canWrite, groups, person, toast } = handle.props

    return (
      <Document title={GUIDES_TITLE}>
        <Layout active="guides" person={person} title={GUIDES_TITLE} toast={toast}>
          <div mix={columnStyle}>
            <ListHeader>
              <PageTitle>{GUIDES_TITLE}</PageTitle>
              {canWrite ? (
                <ListHeaderAction>
                  <ButtonLink href={routes.guides.add.href()}>{NEW_GUIDE_LABEL}</ButtonLink>
                </ListHeaderAction>
              ) : null}
            </ListHeader>
            {groups.length === 0 ? (
              <EmptyState>
                <EmptyStateText>{NO_GUIDE_YET}</EmptyStateText>
              </EmptyState>
            ) : (
              groups.map((group) => (
                <DetailSection id={`section-${group.key}`} titleId={`section-${group.key}-title`}>
                  <DetailSectionHead>
                    <DetailSectionTitle>{group.name}</DetailSectionTitle>
                  </DetailSectionHead>
                  <ListBox>
                    {group.guides.map((guide) => (
                      <GuideRow guide={guide} />
                    ))}
                  </ListBox>
                </DetailSection>
              ))
            )}
          </div>
        </Layout>
      </Document>
    )
  }
}
