import { CardPage } from '@vednemesicnik/ui/card-page/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/solo-card/component.tsx'

import { Document } from './document.tsx'

/**
 * What `/` shows until the meetings' list takes its place: the magazine's mark and the app's
 * name, nothing else, since the release gate holds every path in production.
 */
export function PlaceholderPage() {
  return () => (
    <Document>
      <CardPage>
        <SoloCard hasWordmark title="Schůzky" />
      </CardPage>
    </Document>
  )
}
