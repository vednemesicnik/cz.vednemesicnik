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

import type { Membership } from '../domain/membership.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { Document } from './document.tsx'

export type OverviewPageProps = {
  /** Without the `@`: the domain administrator's address is `admin@` on it (product decision 16). */
  domain: string
  membership: Membership
  person: SignedInPerson
  toast?: PageToast
}

/* The retry of `10c`: the same page, asked again past what is kept. */
const RETRY_HREF = `${routes.home.href()}?retry=1`

/**
 * `/`, the overview, until the dashboard's cards take their place (#1504): the sections the
 * person's groups open, by name, in their order. In no group, the sentence of `10b` naming whom to
 * write to; when a group could not be checked, the callout of `10c` in place of what is missing,
 * which never says the person is in no group (product decision 15).
 */
export function OverviewPage(handle: Handle<OverviewPageProps>) {
  return () => {
    let { domain, membership, person, toast } = handle.props
    let isInNoGroup = !membership.isUnsettled && membership.sections.length === 0
    let admin = `admin@${domain}`

    return (
      <Document>
        <Layout active="overview" person={person} title="Přehled" toast={toast}>
          <PageTitle>Přehled</PageTitle>
          {membership.sections.map((section) => (
            <DetailSection>
              <DetailSectionTitle>{section.name}</DetailSectionTitle>
            </DetailSection>
          ))}
          {membership.isUnsettled ? (
            <Callout tone="warning">
              <CalloutTitle>Sekce skupin teď nejde ověřit</CalloutTitle>
              {tied`Nevíme, ve kterých skupinách jste, protože služba skupin neodpovídá. Odkazy a návody spolku a redakce se ukážou, až odpoví. Zkuste to prosím za chvíli.`}
              <CalloutActions>
                <ButtonLink href={RETRY_HREF} size="sm" variant="outline">
                  Zkusit znovu
                </ButtonLink>
              </CalloutActions>
            </Callout>
          ) : null}
          {isInNoGroup ? (
            <PageLead>
              {tied`Nejste v žádné skupině, která tu má sekci. Do skupiny spolku nebo redakce vás přidá správce domény: napište mu na `}
              <Link href={`mailto:${admin}`}>{admin}</Link>.
            </PageLead>
          ) : null}
        </Layout>
      </Document>
    )
  }
}
