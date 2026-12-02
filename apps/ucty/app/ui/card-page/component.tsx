import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type CardPageProps = { children?: RemixNode }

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

/** A page of one `SignInCard` and nothing else: the sign-in (`20a`) and the placeholder. */
export function CardPage(handle: Handle<CardPageProps>) {
  return () => <div mix={pageStyle}>{handle.props.children}</div>
}
