import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SignInCard } from '@vednemesicnik/ui/sign-in-card/component.tsx'

import { CardPage } from '../ui/card-page/component.tsx'
import { Document } from './document.tsx'

/**
 * What `/` shows until the applicant's form takes its place: the app's name and one sentence,
 * working copy that never reaches production, since the release gate holds every path there.
 */
export function PlaceholderPage() {
  return () => (
    <Document>
      <CardPage>
        <SignInCard hasWordmark title="Účty">
          <p class="vdm-signin__text">
            {tied`Tady brzy požádáte o účet na doméně vednemesicnik.cz.`}
          </p>
        </SignInCard>
      </CardPage>
    </Document>
  )
}
