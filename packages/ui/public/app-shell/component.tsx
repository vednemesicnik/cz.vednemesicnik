import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { DialogReturn } from '../dialog-return/component.tsx'
import { PHONE } from '../page-column.ts'
import { MenuButton } from '../menu-button/component.tsx'
import { ParentReturn } from '../parent-return/component.tsx'
import { PAGE_CHANGE_STATUS_ATTRIBUTE } from '../page-change.ts'
import { VdmLogo } from '../vdm-logo/component.tsx'

export type AppShellProps = {
  /** The page beside the panel: the app's `<main>`. */
  children?: RemixNode
  /**
   * Takes the page out of reach while a question is asked over it, so focus and clicks stay in
   * the question: it is drawn at its own address with no script to open it as a modal.
   */
  isInert?: boolean
  /**
   * The app's `Panel`, drawn twice: beside the page, and as the phone's menu over the whole
   * screen with `isMenu`.
   */
  panel: (isMenu: boolean) => RemixNode
  /** The name in the top bar on a phone: the section, or the item on its detail. */
  title: string
}

/*
 * The panel's 224 px is the drawing's number (`.app` in the canvases' `navrh.css`), so the
 * grid holds it. The main track may shrink under its content, so a long address wraps instead
 * of widening the page. Below 768 px the panel gives way to the top bar (`11e`).
 */
const shellStyle = css({
  display: 'grid',
  gridTemplateColumns: '224px minmax(0, 1fr)',
  minHeight: '100dvh',
  [PHONE]: { gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'auto 1fr' },
})

/* The design system's `.vdm-topbar` and `__title` (`ds/components/bundle.css`), shown on a phone only.
   _Menu_ takes its place at the end in `button-style.ts`, as `[data-top-bar] > &`. */
const topBarStyle = css({
  display: 'none',
  [PHONE]: {
    alignItems: 'center',
    backgroundColor: 'var(--bg-primary)',
    borderBottom: '1px solid var(--border)',
    display: 'flex',
    gap: '10px',
    padding: '12px 16px',
  },
})

const titleStyle = css({
  fontSize: '15px',
  fontWeight: 'var(--font-weight-semibold)',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

/*
 * The panel is exactly as tall as the window and stays there while the page scrolls beside it.
 * On a wrapper, because the panel is the caller's, drawn by `panel`; the aside's own
 * `min-height: 100%` then fills it.
 *
 * `sticky` rather than `fixed`, so the panel keeps its grid track and the page needs no margin
 * for it. It only sticks with `alignSelf: start`: a grid item stretches to the row, and one as
 * tall as the whole page has nowhere to slide. `100dvh` is the visible window, not the one under
 * a browser's toolbars. A window shorter than the panel scrolls the panel itself, and a flick at
 * its end stays in the panel.
 */
const sideStyle = css({
  alignSelf: 'start',
  height: '100dvh',
  overflow: 'hidden auto',
  overscrollBehavior: 'contain',
  position: 'sticky',
  top: 0,
  [PHONE]: { display: 'none' },
})

/* The menu covers the whole screen, so the dialog's own frame, margin and size cap go. */
const menuDialogStyle = css({
  background: 'var(--bg-secondary)',
  border: 0,
  height: '100dvh',
  margin: 0,
  maxHeight: 'none',
  maxWidth: 'none',
  padding: 0,
  width: '100%',
})

/**
 * A screen of an app's administrators: the panel on the left and the page beside it. On a
 * phone the top bar with _Menu_ stands over the page instead, and _Menu_ opens the same panel
 * over the whole screen (`11e`), the same on every screen. Every dialog stands over a page of this
 * shell, so it draws `DialogReturn`, which gives the focus back once one is closed, and
 * `ParentReturn`, which takes a page's `ParentLink` back to where somebody came from.
 */
export function AppShell(handle: Handle<AppShellProps>) {
  let menuId = `panel-menu-${handle.id}`

  return () => {
    let { children, isInert, panel, title } = handle.props

    return (
      <div inert={isInert === true ? true : undefined} mix={shellStyle}>
        <header data-top-bar="" mix={topBarStyle}>
          <VdmLogo size={28} />
          <span mix={titleStyle}>{title}</span>
          <MenuButton controls={menuId} />
        </header>
        <div mix={sideStyle}>{panel(false)}</div>
        <dialog aria-label="Menu" id={menuId} mix={menuDialogStyle}>
          {panel(true)}
          {/* While the menu is open, everything outside it is `inert`, so the sentence of a page
              change started here is said from inside it (Publikace's `32a`). */}
          <span
            class="vdm-sr-only"
            role="status"
            {...{ [PAGE_CHANGE_STATUS_ATTRIBUTE]: '' }}
          ></span>
        </dialog>
        {children}
        <DialogReturn />
        <ParentReturn />
      </div>
    )
  }
}
