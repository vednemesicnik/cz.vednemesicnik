import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { Document } from '../../document.tsx'
import { listHref } from '../requests/list-href.ts'

/**
 * `21e`: an address with no request to open, for whoever decides donations. The whole group gets
 * the notice, and whoever opens it second finds the request deleted, which a plain _Stránka
 * nenalezena_ would make look like a broken link.
 */
export function GonePage() {
  return () => (
    <Document title="Žádost tu není">
      <CardPage>
        <SoloCard appName="Žádosti" title="Žádost tu není">
          <SoloCardText>
            {tied`Zkontrolujte adresu. Pokud jste přišli z upozornění, žádost už je nejspíš vyřízená. Vyřízené žádosti o potvrzení o daru se mažou.`}
          </SoloCardText>
          <ButtonLink
            data-rmx-document
            href={listHref({ kind: DONATION_KIND.id, state: 'waiting' })}
          >
            {tied`Na potvrzení o daru`}
          </ButtonLink>
        </SoloCard>
      </CardPage>
    </Document>
  )
}
