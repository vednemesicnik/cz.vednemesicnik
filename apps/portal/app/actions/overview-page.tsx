import type { Handle } from 'remix/component'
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

import type { Link as StoredLink } from '../data/links.server.ts'
import { canKeep, type Membership } from '../domain/membership.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import type { ShownCard } from '../sources/waiting.server.ts'
import { Document } from './document.tsx'
import { sectionKey } from './links/link-access.ts'
import { EVERYONE_NAME } from './links/link-words.ts'
import { OverviewEveryoneLinks, OverviewLinks } from './overview-links.tsx'
import { SourceGroups } from './source-groups.tsx'

export type OverviewPageProps = {
  /** Now, which the source cards' days and ages are said from. */
  at: Temporal.Instant
  /** Without the `@`: the domain administrator's address is `admin@` on it (product decision 16). */
  domain: string
  /** The links that are not removed, each section's in its order. */
  links: readonly StoredLink[]
  membership: Membership
  person: SignedInPerson
  /** What the sources say waits for the person, in the catalogue's order. */
  sourceCards: readonly ShownCard[]
  toast?: PageToast
}

/* The retry of `10c`: the same page, asked again past what is kept. */
const RETRY_HREF = `${routes.home.href()}?retry=1`

/**
 * `/`, the overview (`11a`): the sources' cards in their two groups, then the sections the
 * person's groups open, in their order, each with its links, and last _Pro všechny_ with the
 * links for everybody, which every signed-in person sees, in no group too. In no group, the
 * sentence of `10b` naming whom to write to; when a group could not be checked, the callout of
 * `10c` in place of what is missing, which never says the person is in no group, while the
 * sources' cards still show (product decision 15).
 */
export function OverviewPage(handle: Handle<OverviewPageProps>) {
  return () => {
    let { at, domain, links, membership, person, sourceCards, toast } = handle.props
    let linksOf = (sectionId: string | null) => links.filter((link) => link.sectionId === sectionId)
    let forEverybody = linksOf(null)
    let isInNoGroup = !membership.isUnsettled && membership.sections.length === 0
    let admin = `admin@${domain}`

    return (
      <Document title="Přehled">
        <Layout active="overview" person={person} title="Přehled" toast={toast}>
          <PageTitle>Přehled</PageTitle>
          <SourceGroups at={at} cards={sourceCards} />
          {membership.sections.map((section) => {
            let own = linksOf(section.id)
            return (
              <DetailSection>
                <DetailSectionTitle>{section.name}</DetailSectionTitle>
                {own.length === 0 ? null : (
                  <OverviewLinks
                    canKeep={canKeep(membership, section.id)}
                    links={own}
                    sectionKey={sectionKey(section.id)}
                  />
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
          {forEverybody.length === 0 ? null : (
            <DetailSection>
              <DetailSectionTitle>{EVERYONE_NAME}</DetailSectionTitle>
              <OverviewEveryoneLinks links={forEverybody} />
            </DetailSection>
          )}
        </Layout>
      </Document>
    )
  }
}
