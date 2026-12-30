import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../../routes.ts'
import { AccountBanner } from '../account-banner/component.tsx'
import { ArrivalBanner } from '../arrival-banner/component.tsx'
import { bannerStyle } from '../public/banner.ts'
import type { Crumb } from '../breadcrumbs/component.tsx'
import { Breadcrumbs } from '../breadcrumbs/component.tsx'
import { Document } from '../document.tsx'
import type { LayoutEditor } from '../layout-editor.ts'
import type { PanelSection } from '../panel/component.tsx'
import { Panel } from '../panel/component.tsx'
import { QuestionDialog } from '../public/question-dialog.tsx'
import { MenuDismiss } from '../row-actions.tsx'
import { ScreenBanner } from '../screen-banner/component.tsx'
import { ToastStack } from '../toast.tsx'
import { WaitingLine } from '../waiting-line/component.tsx'

/**
 * The application shell: the left panel and the page beside it.
 *
 * What this file holds is the arrangement — the two columns, the page's own furniture
 * (the `<header>` that carries the trail and the head, the banner slot, `main`) and the two
 * fixed things that belong to arriving on a screen rather than to any screen. The panel itself
 * is `../panel/`.
 *
 * The design settles the head: title left, primary action right, on one line, with nothing
 * between them. The last breadcrumb is not a link and carries the identity of whatever is
 * on screen.
 */

export type LayoutProps = {
  /** The page head's right-hand side — at most one primary button. */
  actions?: RemixNode
  /** Shown above the content — used for the "supplier not set up" warning. */
  banner?: RemixNode
  breadcrumbs?: Crumb[]
  children?: RemixNode
  /**
   * The one dialog open over this page, for a dialog with an address of its own: the invoice
   * picker of `1g`, and the removals in Nastavení (`9m`).
   *
   * A slot rather than a child because the shell goes `inert` for as long as one is on
   * screen, and the element that has to stay reachable cannot sit inside the subtree being
   * switched off. Absent means no dialog: a node that renders nothing would take the page's
   * keyboard away and leave nothing to hand it to.
   *
   * **A card with no address does not come through here.** `10a`: *„karta nepřidává nic, protože není
   * adresa"* — it is fetched and opened where the reader stands, by `QuestionDialog` below.
   */
  dialog?: RemixNode
  /** Signed-in editor, shown at the foot of the panel. */
  editor?: LayoutEditor
  /** Set by a page made of `packages/ui`, which draws its own heading and the way back itself. */
  hasOwnHead?: boolean
  /**
   * Set by a screen with tabs, which draws {@link ScreenBanner} itself, under them.
   *
   * `9g` keeps the tab strip and the heading one block that does not move — *„na obrazovce se
   * záložkami pod nimi, ne mezi nadpisem a záložkami"* — so the raisable banner cannot come from
   * here on such a screen, and there may only ever be one of it per screen.
   */
  hasTabs?: boolean
  head?: RemixNode
  /** The page's `<h1>`. Falls back to `title`. */
  heading?: string
  /** Sits on the heading's baseline — the invoice detail puts its status tag here. */
  headingAside?: RemixNode
  orgName?: string
  section?: PanelSection
  /** One grey line under the heading. */
  subtitle?: string
  /**
   * Under that line, still in the head's left column.
   *
   * What the head says is what the *app* says about the thing — the tag, the crumbs, the grey
   * line — none of which is printed on it. The invoice detail puts its internal note here for
   * exactly that reason (`7l`): among the cards below it read as a field of the document.
   */
  underSubtitle?: RemixNode
  title?: string
}

const shellStyle = css({
  display: 'grid',
  gridTemplateColumns: '212px minmax(0, 1fr)',
  minHeight: '100vh',

  /* Below the panel's own width plus a usable page, it stacks. */
  '@media (max-width: 720px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

/*
 * Fills what the page column leaves, and stacks — so a screen can push its footer to the
 * bottom edge with `margin-top: auto` instead of guessing a gap. Nothing else changes:
 * a column flex box lays block-level children out exactly as block flow did.
 *
 * No `minHeight: 0` here, deliberately. A flex item's default `min-height: auto` refuses to
 * shrink below its content, and that is what makes a long page *stretch* the grid row rather
 * than spill out of it — which is in turn the only room the sticky panel beside it has to
 * slide in. Set it to 0 and the row stays one viewport tall, the panel scrolls away with the
 * page, and the surface fill stops a screen down.
 */
const mainStyle = css({
  display: 'flex',
  /* Spelled out: the shorthand `flex: 1` comes back as `flex: 1px` once `css()` has put
     units on the bare number, which is a different declaration than the one meant. */
  flexBasis: 0,
  flexDirection: 'column',
  flexGrow: 1,
})

const pageStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  padding: '26px 30px 48px',
})

/* The gap under the trail belongs to the page that lays it out, not to the trail — the
   preview's bar sets its own. */
const crumbsRowStyle = css({ marginBottom: '12px' })

const headStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  gap: '20px',
  marginBottom: '22px',

  /*
   * The page title. `display-sm` brings 1.2 with it, which is what display type wants —
   * a heading is one line and has no second one to breathe against. If the header ever
   * reads tight, the space belongs in `margin` here, where it is visible and editable,
   * rather than in a leading nobody would think to look at.
   */
  '& h1': {
    fontSize: 'var(--font-size-display-sm)',
    lineHeight: 'var(--line-height-display-sm)',
    margin: '0 0 4px',
  },
})

const headingRowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
})

const subtitleStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/*
 * Wraps, the way `headingRowStyle` above it already does. The invoice form's head is the fullest
 * in the app (`5e`: *Uloženo 14:22 · Náhled · Vystavit a… ▾*), and below about 900 px it no
 * longer fits beside the title — without this the head pushed the whole page sideways instead,
 * which is the one failure a reader cannot work around. A head that fits is unaffected: `wrap`
 * only ever takes effect once a line is full.
 *
 * The readout is the block's **first child** rather than a third column of the head, which is
 * what keeps `Drobečky a hlavička stránky` — *„titul vlevo, hlavní akce vpravo na stejné lince —
 * mezi nimi nikdy nic dalšího"*: it takes no place in that gap, it travels right with the acts.
 */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  justifyContent: 'flex-end',
  marginLeft: 'auto',
  /* Without this the wrap above never fires: a flex item's `min-width` is `auto`, so this box
     refuses to be squeezed below the one line its buttons make, and the page is pushed sideways
     instead of the buttons folding. */
  minWidth: 0,
})

/* The box is `../banner.ts`, shared with the card; the space under it belongs to this page's
   flow and to nothing else. */
const bannerRowStyle = css({ marginBottom: '18px' })

export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let {
      actions,
      banner,
      breadcrumbs = [],
      children,
      dialog,
      editor,
      hasOwnHead,
      hasTabs,
      head,
      heading,
      headingAside,
      orgName,
      section,
      subtitle,
      title,
      underSubtitle,
    } = handle.props

    let pageHeading = hasOwnHead === true ? undefined : (heading ?? title)
    let hasTrail = breadcrumbs.length > 0

    return (
      <Document head={head} title={title}>
        {/*
          `inert` is what makes `aria-modal` true for the one dialog this slot still carries:
          the invoice picker of `1g`, which is a screen with an address rather than a card.
          The attribute promises that everything outside is unavailable, and it only speaks to
          assistive tech — the tab order is the browser's, so without this the keyboard walks
          out of the panel and into the page behind it. `1g` (40 Odběratel - opakování) names the mechanism
          and why it survives only here: *„Dokud dialog stojí, nese zbytek stránky `inert` … je to
          jediné místo aplikace, kde ten mechanismus zůstává"*.

          A confirmation needs none of it: `showModal()` makes the rest of the document inert
          from the specification — `10a`, *Kartu nese nativní `<dialog>`*.
        */}
        <div inert={dialog === undefined ? undefined : true} mix={shellStyle}>
          <Panel
            editor={editor}
            orgName={orgName}
            section={section}
            signOutHref={routes.auth.askSignOut.href()}
          />

          <div mix={pageStyle}>
            {/*
              The screen's banner, and `<header>` is what says so: the trail, the title, the state
              beside it, the descriptive line and the acts of the screen. The trail stands inside
              it — `04 Navigace a hlášky`, spec *Drobečky a hlavička stránky*, draws the two as one
              block, and the preview's bar carries its own trail for the same reason
              (`../../actions/invoices/invoice-preview.tsx`).

              The element only maps to `role="banner"` while nothing sectioning stands above it,
              and nothing does: `pageStyle` and `shellStyle` are plain `<div>`s and `Document`
              renders the shell straight into `<body>`. The panel is an `<aside>` but a sibling of
              `pageStyle`, not a parent, so it does not take the role away.

              A wrapper rather than `headStyle` on the element itself: that block is the flex row
              that keeps *„Titul vlevo, hlavní akce vpravo na stejné lince — mezi nimi nikdy nic
              dalšího"*, and folding the trail into its first column would line the acts up with
              the trail instead of the title.
            */}
            {hasTrail || pageHeading !== undefined ? (
              <header>
                {hasTrail ? (
                  <div mix={crumbsRowStyle}>
                    <Breadcrumbs crumbs={breadcrumbs} />
                  </div>
                ) : null}

                {pageHeading === undefined ? null : (
                  <div mix={headStyle}>
                    <div>
                      <div mix={headingRowStyle}>
                        <h1>{pageHeading}</h1>
                        {headingAside}
                      </div>
                      {subtitle === undefined ? null : <div mix={subtitleStyle}>{subtitle}</div>}
                      {underSubtitle}
                    </div>
                    {actions === undefined ? null : <div mix={actionsStyle}>{actions}</div>}
                  </div>
                )}
              </header>
            ) : null}

            <AccountBanner />

            {banner === undefined ? null : <div mix={[bannerStyle, bannerRowStyle]}>{banner}</div>}

            {/*
              Here rather than in a page's own markup, for the reason `ToastStack` is on the
              layout: what it reports happened somewhere else and redirected here, so it belongs
              to the arrival and no screen has an opinion about it. It draws itself out of the
              request; see `../arrival-banner.tsx`.

              Above the raisable banner because it was already true when the page was asked for,
              while that one reports something that happened after it was drawn.
            */}
            <ArrivalBanner />

            {/*
              Under the head and above the content, which is where `9g` puts a banner on a screen
              without tabs. It stands after the slot above it because that one reports the
              *record* — a supplier with nothing filled in, a customer in the archive — and this
              one reports what just happened to the person reading.
            */}
            {hasTabs === true ? null : <ScreenBanner />}

            <main mix={mainStyle}>{children}</main>
          </div>
          {/*
            On the layout rather than on any page: the message belongs to the *arrival*,
            not to a screen — whatever caused it happened somewhere else and redirected
            here. It reads itself out of the request; see `toast.tsx`.
          */}
          <ToastStack />
          {/*
            Here for the same reason and once for the whole document: one listener serves
            every menu on the page, and the invoice table draws one per row. See
            `../row-actions.tsx`.
          */}
          <MenuDismiss />
        </div>
        {/*
          The document's own line, which is the one every wait that repaints the whole page
          lights. A region with an address of its own draws another beside itself and this one
          stays out of it — *„linka je horní hrana toho kusu obrazovky, který se mění"*.

          Outside the shell for the same reason as the dialog below, and it matters more
          here: a confirmation is the longest wait in the app, and a line switched off with
          the page under the card would be missing exactly when it is owed. See
          `../waiting-line/component.tsx`.
        */}
        <WaitingLine />
        {/*
          Outside the shell, which is the whole point: everything above is switched off
          while one of these is on screen, so the dialog has to stand beside that subtree
          rather than in it.
        */}
        {dialog}
        {/*
          The shell owns the card because the acts that open one are on three screens and the
          sign-out link is on every screen — threading it through fifteen controllers would be
          the same card, fifteen times. It draws nothing until a `[data-ask]` link is clicked,
          so a signed-out screen has no use for it.
        */}
        {editor === undefined ? null : <QuestionDialog />}
      </Document>
    )
  }
}
