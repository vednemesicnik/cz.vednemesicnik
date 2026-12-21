import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../routes.ts'
import { TALLEST_TOAST } from '../../ui/tallest-toast.ts'
import { Document } from '../document.tsx'

export type NotInvitedPageProps = {
  /** The signed-in account, which an invitation would have to name. */
  account: string
  organiserName: string
  title: string
}

/**
 * `10c`, a signed-in domain user who is not invited: the meeting's title and who organises it,
 * nothing else, and the way to the overview. A state, not a way in: the card carries no
 * magazine's name, and it stands alone on the page.
 */
export function NotInvitedPage(handle: Handle<NotInvitedPageProps>) {
  return () => {
    let { account, organiserName, title } = handle.props
    return (
      <Document title="Nejste mezi pozvanými">
        <CardPage>
          <SoloCard title="Nejste mezi pozvanými">
            <SoloCardText>
              {tied`Požádejte organizátora o pozvání pro účet ${account}. Schůzku ${title} organizuje ${organiserName}.`}
            </SoloCardText>
            <ButtonLink href={routes.home.href()} tone="neutral" variant="outline">
              Na přehled schůzek
            </ButtonLink>
          </SoloCard>
          <PageToasts tallest={TALLEST_TOAST} />
        </CardPage>
      </Document>
    )
  }
}
