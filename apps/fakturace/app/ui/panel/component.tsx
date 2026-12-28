import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../../routes.ts'
import { Avatar } from '../avatar/component.tsx'
import type { LayoutEditor } from '../layout-editor.ts'
import { focusRing } from '../public/focus.ts'
import { NAV_LINK_BLEED, PANEL_INSET } from './geometry.ts'
import { NavLink } from './nav-link.tsx'

/**
 * The application's left panel.
 *
 * The design settles a few things this file exists to hold in place:
 *
 * - the panel is 212 px, filled with the surface tone, and has no vertical rule
 *   beside it — the fill is the separation;
 * - it carries only navigation that works. Nothing greyed out and "coming soon";
 * - the account sits at the bottom of the panel, never in a top bar, and never
 *   with the person's Google photo — an initial in a circle;
 * - the way out sits under the account, as a third row: a quiet link, not a nav item,
 *   and it asks before it acts rather than signing out on the click.
 */

/** Which nav item is current. `null` for pages outside the tab set (preview, sign-in). */
export type PanelSection = 'customers' | 'invoices' | 'settings' | null

/** Shown under the wordmark when the caller has no settings loaded to pass a real one. */
const DEFAULT_ORG = 'Vedneměsíčník, z. s.'

/**
 * The panel is exactly the height of the window and stays there while the page
 * scrolls beside it.
 *
 * `sticky` rather than `fixed`, so the panel keeps its grid column and the page
 * beside it needs no compensating margin. It only sticks because of `alignSelf:
 * start`: a grid item stretches to the row by default, and an item as tall as the
 * whole row has nowhere to slide to — the effect looks like sticky silently not
 * working, and this one line is the fix.
 *
 * `100dvh`, not `100vh`, so the panel matches the *visible* window rather than
 * reaching under a mobile browser's own toolbars.
 *
 * It is also the panel, not the navigation, that scrolls when the window is shorter than
 * the panel's content — the wordmark and the account go with it. On a window that short
 * there is nothing worth pinning, and the alternative costs the navigation its bleed.
 * A scroll container's automatic minimum size is zero, which is what stops a long
 * organisation name from widening the 212 px column as well.
 */
const panelStyle = css({
  alignSelf: 'start',
  background: 'var(--color-surface)',
  display: 'flex',
  flexDirection: 'column',
  height: '100dvh',
  /* Both axes spelled out. With one axis anything but `visible` the other computes to `auto`
     (CSS Overflow 3) — which is how a lone `overflow-y` on the navigation grew a sideways
     scrollbar. Saying both here keeps that from coming back. */
  overflow: 'hidden auto',
  /* A flick at the end of the panel scrolls the panel, never the page behind it. */
  overscrollBehavior: 'contain',
  /* Stays on the panel: the clipping is an inline-axis problem, and this is also the only
     place that gives the last item air on a panel with nobody signed in under it. */
  paddingBlock: '24px',
  position: 'sticky',
  top: 0,

  /* Stacked, the panel is just the top of the page and pinning it would eat the screen. */
  '@media (max-width: 720px)': {
    height: 'auto',
    position: 'static',
  },
})

/**
 * A plain flex column, as `.sb` is in the design — no scroll container of its own.
 *
 * It does not need to grow, either: `accountStyle`'s `margin-top: auto` is what puts the
 * account at the foot of the panel, and the space above it is the panel's to give.
 */
const navStyle = css({
  display: 'flex',
  flexDirection: 'column',
  paddingInline: `${PANEL_INSET - NAV_LINK_BLEED}px`,
})

/*
 * No `role="list"` alongside `list-style: none`. Safari drops list semantics when the
 * markers go, but since 2023 it makes an exception for a list inside `<nav>`, which this
 * is.
 */
const navListStyle = css({
  display: 'flex',
  flexDirection: 'column',
  listStyle: 'none',
  margin: 0,
  padding: 0,
})

/* Family, size and weight separately, because a `font:` shorthand cannot carry a
   `calc()` size. The leading is the step's like everywhere else — the mark is one line
   inside a block that sets its own margin, so nothing hangs on it being tighter. */
const brandStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-md)',
  marginBottom: '26px',
  paddingInline: `${PANEL_INSET}px`,
})

/* The one place accent colour appears in typography — the full stop, nothing else. */
const brandDotStyle = css({ color: 'var(--color-accent)' })

const brandOrgStyle = css({
  color: 'var(--color-ink-soft)',
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 400,
  lineHeight: 'var(--line-height-2xs)',
  marginTop: '2px',
})

/*
 * Two rows stacked: the person on one line and the way out under them, starting back at
 * the panel's own inset rather than indented past the avatar.
 *
 * A column, not the grid this used to be, because the identity row is where the last 9 px
 * of the inset has to live — the avatar cannot carry it itself, the sign-out dialog shows
 * the same one and would move with it.
 */
const accountStyle = css({
  display: 'flex',
  flexDirection: 'column',
  marginTop: 'auto',
  padding: `20px ${PANEL_INSET - NAV_LINK_BLEED}px 0`,
  rowGap: '7px',
})

const accountIdentityStyle = css({
  alignItems: 'center',
  columnGap: '9px',
  display: 'flex',
  paddingInline: `${NAV_LINK_BLEED}px`,
})

const accountNameStyle = css({
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  minWidth: 0,
  overflow: 'hidden',
})

const accountEmailStyle = css({
  color: 'var(--color-ink-soft)',
  display: 'block',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  /* Without this the address wraps to a second line and `text-overflow` never fires — it
     only has something to trim once the text is refused a line break. */
  whiteSpace: 'nowrap',
})

/*
 * The design's `.sb a.out`, and the one place the panel's four links part company.
 *
 * The three above are destinations, and any of them can become the current one — so their
 * hover is a run-up to the very fill that `aria-current` paints. Signing out is not a
 * destination in that list, it is an action on the account, so its hover is typographic:
 * accent and an underline, no wash. Give it the wash and it reads as a fourth section.
 *
 * The nav item's *box* it does take, because in the design this link sits inside the panel
 * and inherits it: `6px 9px` of padding, paid against the account's own inset the same way
 * a nav link pays it against the navigation's. It paints nothing — the words still start on
 * the panel's left edge — but it puts air between the e-mail and the link and makes the
 * target 26 px tall instead of 14. The radius is not decoration either: it is the shape the
 * focus ring follows.
 *
 * The design writes `background: transparent` on this hover to beat `.sb a:hover` in its own
 * cascade. Here the two are separate classes and no wash ever reaches this element, so that
 * declaration would null out something that was never set.
 */
const signOutLinkStyle = css({
  alignSelf: 'start',
  borderRadius: '8px',
  color: 'var(--color-ink-soft)',
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  padding: `6px ${NAV_LINK_BLEED}px`,
  textDecoration: 'none',

  '&:hover': {
    color: 'var(--color-accent)',
    textDecoration: 'underline',
  },

  ...focusRing,
})

export type PanelProps = {
  /** Signed-in editor, shown at the foot of the panel. Absent on the sign-in screen. */
  editor?: LayoutEditor
  orgName?: string
  section?: PanelSection
  /**
   * Where the way out points. Built by the shell rather than here, because the same address
   * is what the dialog closes back to and deriving it twice is how the two drift apart.
   */
  signOutHref: string
}

export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { editor, orgName = DEFAULT_ORG, section = null, signOutHref } = handle.props

    return (
      <aside aria-label="Panel aplikace" mix={panelStyle}>
        <div mix={brandStyle}>
          Fakturace<span mix={brandDotStyle}>.</span>
          <div mix={brandOrgStyle}>{orgName}</div>
        </div>

        {/* The widest rung of the ladder `04 Navigace a hlášky` sets out — *Sekce aplikace* reaches
            the whole app, *Části odběratele* one record, *Cesta ke stránce* this page — so a
            reader picks by how far the jump goes. The name says that reach and never the
            role, which is why none of the three carries the word *navigace*. */}
        <nav aria-label="Sekce aplikace" mix={navStyle}>
          <ul mix={navListStyle}>
            <li>
              <NavLink current={section === 'invoices'} href={routes.invoices.index.href()}>
                Faktury vydané
              </NavLink>
            </li>
            {/*
              No "Nová faktura" here. The panel is for places, and a new invoice is
              an action — it already has the primary button on the overview and on
              every customer's page, which is where somebody is standing when they
              decide to write one.
            */}
            <li>
              <NavLink current={section === 'customers'} href={routes.customers.index.href()}>
                Odběratelé
              </NavLink>
            </li>
            <li>
              <NavLink current={section === 'settings'} href={routes.settings.index.href()}>
                Nastavení
              </NavLink>
            </li>
          </ul>
        </nav>

        {editor === undefined ? null : (
          <div mix={accountStyle}>
            <div mix={accountIdentityStyle}>
              <Avatar name={editor.displayName} />
              <span mix={accountNameStyle}>
                {editor.displayName}
                <span mix={accountEmailStyle}>{editor.email}</span>
              </span>
            </div>
            <a data-ask href={signOutHref} mix={signOutLinkStyle}>
              Odhlásit se
            </a>
          </div>
        )}
      </aside>
    )
  }
}
