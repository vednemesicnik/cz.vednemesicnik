import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { Document } from '../../document.tsx'

/**
 * `10x`: the application is deleted, and what the app cannot reach is said: a declaration saved
 * into the computer.
 */
export function DiscardedPage(_handle: Handle) {
  return () => {
    let title = tied`Rozepsaná přihláška je smazaná`
    return (
      <Document isUnlisted title={title}>
        <CardPage>
          <SoloCard title={title}>
            <SoloCardText>{tied`S přihláškou se smazaly i vyplněné údaje a ověření e-mailu.`}</SoloCardText>
            <SoloCardText>
              {tied`Pokud jste si na sdílené zařízení uložili PDF, sken nebo fotku prohlášení, smažte i tyto soubory.`}
            </SoloCardText>
            <ButtonLink href={routes.form.membership.index.href()} variant="outline">
              {tied`Vyplnit novou přihlášku`}
            </ButtonLink>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
