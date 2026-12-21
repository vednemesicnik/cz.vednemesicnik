import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'
import { VdmLogo } from '../vdm-logo/component.tsx'
import { Wordmark } from '../wordmark/component.tsx'

export type SoloCardProps = {
  /**
   * The app's name in a quiet line over the title, on a card somebody lands on without knowing
   * where they are (Portál's `31a`). Never with `hasWordmark`, whose title names the app.
   */
  appName?: string
  children?: RemixNode
  /** The magazine's name between the mark and the title, only on the sign-in itself (`10a`). */
  hasWordmark?: boolean
  title: string
}

/*
 * The design system's `.vdm-signin` (`ds/components/bundle.css`, 0zgyl1ao), with `layout="auto"`: below
 * 768 px the frame goes. `overflow-wrap: anywhere` on the root holds for every line of the card
 * (v1y9ogzg). With the wordmark the title is smaller, which the title reads from the root. What
 * the card sets on a link or a button in it is in `public/link/` and `public/button-style.ts`,
 * as `[data-solo-card] &`.
 */
const cardStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: 'var(--shadow-md)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '16px',
  maxWidth: '400px',
  overflowWrap: 'anywhere',
  padding: '32px',
  width: '100%',

  '&[data-has-wordmark]': {
    '--solo-card-title-line-height': 1.4,
    '--solo-card-title-size': '17px',
  },
  [PHONE]: {
    background: 'transparent',
    border: 0,
    borderRadius: 0,
    boxShadow: 'none',
    maxWidth: 'none',
    padding: '24px 0',
  },
})

const headStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  textAlign: 'center',
})

const namesStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
})

/* The design system's `.vdm-signin__app`. */
const appNameStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.4,
  margin: 0,
})

const titleStyle = css({
  fontSize: 'var(--solo-card-title-size, 24px)',
  fontWeight: 'var(--font-weight-semibold)',
  letterSpacing: 0,
  lineHeight: 'var(--solo-card-title-line-height, 1.25)',
  margin: 0,
  textWrap: 'balance',
})

/**
 * The one card of a page without the panel: a sign-in, the state after signing out, a step of a
 * form that stands alone, a placeholder. The design system's `AdminSignInCard` with
 * `layout="auto"`: a card from 768 px, and below it the same content without the frame (`10c`).
 * The children are the card's parts — a Callout, buttons, `SoloCardText`, `SoloCardNote` — 16 px
 * apart.
 */
export function SoloCard(handle: Handle<SoloCardProps>) {
  return () => {
    let { appName, children, hasWordmark = false, title } = handle.props
    let heading = <h1 mix={titleStyle}>{title}</h1>
    let name = hasWordmark ? (
      <Wordmark as="p" size={28} weight={700} />
    ) : appName === undefined ? null : (
      <p mix={appNameStyle}>{appName}</p>
    )

    return (
      <div data-has-wordmark={hasWordmark ? '' : undefined} data-solo-card="" mix={cardStyle}>
        <div mix={headStyle}>
          <VdmLogo size={40} />
          {name === null ? (
            heading
          ) : (
            <div mix={namesStyle}>
              {name}
              {heading}
            </div>
          )}
        </div>
        {children}
      </div>
    )
  }
}
