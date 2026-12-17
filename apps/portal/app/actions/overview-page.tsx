import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { GuideSummary } from '../data/guides.server.ts'
import type { Link as StoredLink } from '../data/links.server.ts'
import { canKeep, type Membership } from '../domain/membership.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { Document } from './document.tsx'
import { sectionKey } from './links/link-access.ts'
import { EVERYONE_NAME } from './links/link-words.ts'
import { OverviewGuides } from './overview-guides.tsx'
import { OverviewEveryoneLinks, OverviewLinks } from './overview-links.tsx'

export type OverviewPageProps = {
  /** Without the `@`: the domain administrator's address is `admin@` on it (product decision 16). */
  domain: string
  /** Every guide, by title; the page shows those of the person's sections and the shared ones. */
  guides: readonly GuideSummary[]
  /** The links that are not removed, each section's in its order. */
  links: readonly StoredLink[]
  membership: Membership
  person: SignedInPerson
  toast?: PageToast
}

/* A section's links and guides side by side (`11a`), one under the other on a narrow page. */
const columnsStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
})

/* The retry of `10c`: the same page, asked again past what is kept. */
const RETRY_HREF = `${routes.home.href()}?retry=1`

/**
 * `/`, the overview, until the dashboard's cards take their place (#1504): the sections the
 * person's groups open, in their order, each with its links and guides, and last _Pro všechny_
 * with the links and the shared guides for everybody, which every signed-in person sees, in no group too (`11a`). In no group, the sentence of `10b` naming whom to
 * write to; when a group could not be checked, the callout of `10c` in place of what is missing,
 * which never says the person is in no group (product decision 15).
 */
export function OverviewPage(handle: Handle<OverviewPageProps>) {
  return () => {
    let { domain, guides, links, membership, person, toast } = handle.props
    let linksOf = (sectionId: number | null) => links.filter((link) => link.sectionId === sectionId)
    let guidesOf = (sectionId: number | null) =>
      guides.filter((guide) => guide.sectionId === sectionId)
    let forEverybody = linksOf(null)
    let shared = guidesOf(null)
    let isInNoGroup = !membership.isUnsettled && membership.sections.length === 0
    let admin = `admin@${domain}`

    return (
      <Document title="Přehled">
        <Layout active="overview" person={person} title="Přehled" toast={toast}>
          <PageTitle>Přehled</PageTitle>
          {membership.sections.map((section) => {
            let own = linksOf(section.id)
            let ownGuides = guidesOf(section.id)
            return (
              <DetailSection>
                <DetailSectionTitle>{section.name}</DetailSectionTitle>
                {own.length === 0 && ownGuides.length === 0 ? null : (
                  <div mix={columnsStyle}>
                    {own.length === 0 ? null : (
                      <OverviewLinks
                        canKeep={canKeep(membership, section.id)}
                        links={own}
                        sectionKey={sectionKey(section.id)}
                      />
                    )}
                    {ownGuides.length === 0 ? null : <OverviewGuides guides={ownGuides} />}
                  </div>
                )}
              </DetailSection>
            )
          })}
          {membership.isUnsettled ? (
            <Callout tone="warning">
              <CalloutTitle>Na přehledu mohou chybět sekce</CalloutTitle>
              {tied`Zkuste to za chvíli znovu. Členství se nepodařilo ověřit u všech skupin.`}
              <CalloutActions>
                <ButtonLink href={RETRY_HREF} size="sm" variant="outline">
                  Zkusit znovu
                </ButtonLink>
              </CalloutActions>
            </Callout>
          ) : null}
          {isInNoGroup ? (
            <PageLead>
              {tied`Nejste v žádné skupině, která tu má sekci. O přidání do skupiny požádejte správce domény na adrese `}
              <Link href={`mailto:${admin}`}>{admin}</Link>.
            </PageLead>
          ) : null}
          {forEverybody.length === 0 && shared.length === 0 ? null : (
            <DetailSection>
              <DetailSectionTitle>{EVERYONE_NAME}</DetailSectionTitle>
              <OverviewEveryoneLinks guides={shared} links={forEverybody} />
            </DetailSection>
          )}
        </Layout>
      </Document>
    )
  }
}
