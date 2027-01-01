import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN, WIDE_PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'

import { ToastKey } from '../../middleware/toasts.server.ts'
import { AccountBanner } from '../account-banner/component.tsx'
import type { Crumb } from '../breadcrumbs/component.tsx'
import { Breadcrumbs } from '../breadcrumbs/component.tsx'
import { Document } from '../document.tsx'
import { FailedDownload } from '../failed-download/component.tsx'
import { WaitingDownload } from '../waiting-download/component.tsx'
import { JobsBanner } from '../jobs-banner/component.tsx'
import type { LayoutEditor } from '../layout-editor.ts'
import { OldLook } from '../old-look/component.tsx'
import type { PanelSection } from '../panel/component.tsx'
import { Panel } from '../panel/component.tsx'
import { bannerStyle } from '../public/banner.ts'
import { MenuDismiss } from '../row-actions.tsx'

export type LayoutProps = {
  /** The page head's right-hand side — at most one primary button. */
  actions?: RemixNode
  /** Shown above the content — used for the "supplier not set up" warning. */
  banner?: RemixNode
  breadcrumbs?: Crumb[]
  children?: RemixNode
  /**
   * The dialog open over this page at an address of its own. A slot rather than a child, because
   * the page is `inert` while one stands over it, so the dialog cannot stand inside it.
   */
  dialog?: RemixNode
  /** Whoever is signed in, with what they may open. */
  editor: LayoutEditor
  /**
   * Set by a page made of `@vednemesicnik/ui`, which draws its own head. Every other page keeps the
   * app's own look and has its head drawn here.
   */
  hasOwnHead?: boolean
  /** The page's `<h1>`. Falls back to `title`. */
  heading?: string
  /** Sits on the heading's baseline — the invoice detail puts its status tag here. */
  headingAside?: RemixNode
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
  title: string
}

/* Room for the tallest toast: a new administrator with a long address, four lines on a phone
   320 px wide. The room may be more than the toast, never less. */
const TALLEST_TOAST = 102

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })
const wideMainStyle = css({ ...WIDE_PAGE_COLUMN, ...TOAST_ROOM })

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
 * in the app (`5e`: *Uloženo 14:22 · Náhled · Vystavit…*), and below about 900 px it no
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

/* The space under the box of `../public/banner.ts`, which carries none of its own. */
const bannerRowStyle = css({ marginBottom: '18px' })

type OldHeadProps = Pick<
  LayoutProps,
  'actions' | 'breadcrumbs' | 'headingAside' | 'subtitle' | 'underSubtitle'
> & { heading: string }

/** The trail, the title on one line with the acts, and what the app says about the thing. */
function OldHead(handle: Handle<OldHeadProps>) {
  return () => {
    let { actions, breadcrumbs = [], heading, headingAside, subtitle, underSubtitle } = handle.props

    return (
      <header>
        {breadcrumbs.length > 0 ? (
          <div mix={crumbsRowStyle}>
            <Breadcrumbs crumbs={breadcrumbs} />
          </div>
        ) : null}
        <div mix={headStyle}>
          <div>
            <div mix={headingRowStyle}>
              <h1>{heading}</h1>
              {headingAside}
            </div>
            {subtitle === undefined ? null : <div mix={subtitleStyle}>{subtitle}</div>}
            {underSubtitle}
          </div>
          {actions === undefined ? null : <div mix={actionsStyle}>{actions}</div>}
        </div>
      </header>
    )
  }
}

/**
 * A page of the signed-in: Fakturace's panel beside the page, on the shared shell, with the banners
 * of the app's account and of its failing jobs over it and the report of the previous request under it.
 */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let {
      banner,
      children,
      dialog,
      editor,
      hasOwnHead = false,
      heading,
      section,
      title,
      ...head
    } = handle.props
    let context = getContext()
    let isInert = dialog !== undefined

    return (
      <Document title={title}>
        <AppShell
          isInert={isInert}
          panel={(isMenu) => <Panel editor={editor} isMenu={isMenu} section={section} />}
          title={title}
        >
          <main mix={hasOwnHead ? mainStyle : wideMainStyle}>
            <AccountBanner />
            <JobsBanner />
            <FailedDownload />
            <WaitingDownload />
            {hasOwnHead ? (
              children
            ) : (
              <OldLook>
                <OldHead {...head} heading={heading ?? title} />
                {banner === undefined ? null : (
                  <div mix={[bannerStyle, bannerRowStyle]}>{banner}</div>
                )}
                {children}
                <MenuDismiss />
              </OldLook>
            )}
            <PageToasts
              isUnderDialog={isInert}
              /* A refused form is drawn at an address that may take only that form, so no page is
                 offered there to look at. */
              pageHref={context.method === 'GET' ? undefined : null}
              tallest={TALLEST_TOAST}
              toast={context.get(ToastKey) ?? undefined}
            />
          </main>
        </AppShell>
        {dialog}
      </Document>
    )
  }
}
