import { css } from 'remix/component'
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
 * What `/` shows until the meetings' list takes its place: the magazine's mark and the app's
 * name, nothing else, since the release gate holds every path in production. No sentence: the
 * design system's card has no part for one in `packages/ui`, and Schůzky writes no `vdm-*` class
 * by hand (`design-system-classes.test.ts`).
 */
export function PlaceholderPage() {
  return () => (
    <Document>
      <div mix={pageStyle}>
        <SignInCard hasWordmark title="Schůzky" />
      </div>
    </Document>
  )
}
