import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { NOT_LOADED } from '@vednemesicnik/ui/public/error-words.ts'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { Document } from '../../document.tsx'

/** The scan's own tab when its file could not be read (`23c`); the application stays open. */
export function ScanFailedPage(handle: Handle<{ retryHref: string }>) {
  return () => (
    <Document title={NOT_LOADED.title}>
      <CardPage>
        <SoloCard appName="Žádosti" title={NOT_LOADED.title}>
          <SoloCardText>{tied`Zkuste sken otevřít za chvíli znovu. Teď ho nejde načíst.`}</SoloCardText>
          <ButtonLink data-rmx-document href={handle.props.retryHref}>
            Zkusit znovu
          </ButtonLink>
        </SoloCard>
      </CardPage>
    </Document>
  )
}
