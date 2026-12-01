import { css } from 'remix/component'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SignInCard } from '@vednemesicnik/ui/sign-in-card/component.tsx'

import { Document } from './document.tsx'

/*
 * The card in the middle of the window from 768 px, on the secondary ground; below, the card's
 * own media query drops its frame and the column starts near the top, as Publikace's sign-in.
 */
const pageStyle = css({
  alignItems: 'center',
  background: 'var(--bg-secondary)',
  boxSizing: 'border-box',
  display: 'flex',
  justifyContent: 'center',
  minHeight: '100dvh',
  padding: '48px 24px',
  '@media (max-width: 767.98px)': {
    alignItems: 'flex-start',
    background: 'var(--bg-primary)',
    padding: '32px 20px',
  },
})

/**
 * What `/` shows until the applicant's form takes its place: the app's name and one sentence,
 * working copy that never reaches production, since the release gate holds every path there.
 */
export function PlaceholderPage() {
  return () => (
    <Document>
      <div mix={pageStyle}>
        <SignInCard hasWordmark title="Účty">
          <p class="vdm-signin__text">
            {tied`Tady brzy požádáte o účet na doméně vednemesicnik.cz.`}
          </p>
        </SignInCard>
      </div>
    </Document>
  )
}
