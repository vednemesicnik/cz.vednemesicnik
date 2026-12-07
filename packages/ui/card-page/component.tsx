import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

export type CardPageProps = { children?: RemixNode }

/*
 * The card in the middle of the window from 768 px, on the secondary ground the drawings stand
 * it on; below, the card's own media query drops its frame and the column starts near the top.
 */
const pageStyle = css({
  alignItems: 'center',
  background: 'var(--bg-secondary)',
  boxSizing: 'border-box',
  display: 'flex',
  justifyContent: 'center',
  minHeight: '100dvh',
  padding: '48px 24px',
  [PHONE]: {
    alignItems: 'flex-start',
    background: 'var(--bg-primary)',
    padding: '32px 20px',
  },
})

/**
 * A page of one `SignInCard` or `SignedOutCard` and nothing else: a sign-in, the state after
 * signing out, a step of a form that stands alone, a placeholder.
 */
export function CardPage(handle: Handle<CardPageProps>) {
  return () => <div mix={pageStyle}>{handle.props.children}</div>
}
