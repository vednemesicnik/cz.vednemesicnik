import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { MANUAL_PATH } from '../manual-path.ts'
import { PHONE } from '../page-column.ts'
import { PageFoot } from '../page-foot/component.tsx'

export type CardPageProps = {
  children?: RemixNode
  /** The manual, or the anchor of the one chapter the page's reader has in it. */
  manualHref?: string
}

/* A column at least the window's height, on the secondary ground the drawings stand the card on
   from 768 px, whose last child is the foot (`30b`). */
const pageStyle = css({
  background: 'var(--bg-secondary)',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100dvh',
  [PHONE]: { background: 'var(--bg-primary)' },
})

/*
 * The card in the middle of what the foot leaves from 768 px; below, the card's own media query
 * drops its frame and the column starts near the top.
 */
const cardAreaStyle = css({
  alignItems: 'center',
  boxSizing: 'border-box',
  display: 'flex',
  flex: '1 0 auto',
  justifyContent: 'center',
  padding: '48px 24px',
  [PHONE]: { alignItems: 'flex-start', padding: '32px 20px' },
})

/**
 * A page of one `SoloCard` or `SignedOutCard` and nothing else: a sign-in, the state after
 * signing out, a step of a form that stands alone, a placeholder. It ends with `PageFoot`, since
 * every reader of such a page has a chapter in the manual (`30b`).
 */
export function CardPage(handle: Handle<CardPageProps>) {
  return () => (
    <div mix={pageStyle}>
      <div mix={cardAreaStyle}>{handle.props.children}</div>
      <PageFoot href={handle.props.manualHref ?? MANUAL_PATH} />
    </div>
  )
}
