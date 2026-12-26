import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'

import { Document } from './document.tsx'

/** What `/` shows until the overview takes its place: the magazine's mark and the app's name. */
export function PlaceholderPage() {
  return () => (
    <Document>
      <CardPage>
        <SoloCard hasWordmark title="Úkoly" />
      </CardPage>
    </Document>
  )
}
