import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { AccountBanner, type AccountBannerProps } from '../account-banner/component.tsx'
import { JobsBanner } from '../jobs-banner/component.tsx'
import { Panel, type PanelPerson, type PanelSection } from '../panel/component.tsx'
import { AppShell } from '@vednemesicnik/ui/app-shell/component.tsx'
import { PAGE, PAGE_COLUMN, PHONE, PHONE_PAGE } from '@vednemesicnik/ui/page-column.ts'
import {
  PAGE_CHANGE_FAILURE_ATTRIBUTE,
  PAGE_CHANGE_STATUS_ATTRIBUTE,
} from '../public/page-change.ts'
import { type ToastMessage, Toasts } from '../toast/component.tsx'

export type LayoutProps = {
  /** The panel section this page belongs to. */
  active: PanelSection
  children?: RemixNode
  /**
   * The state of the Drive account, for the banner over the page while it is not connected
   * (`14g`, `14c`). Every screen of the editors-in-chief passes it.
   */
  driveAccount: Omit<AccountBannerProps, 'isOnSettings'>
  /**
   * Takes the page out of reach while a question is asked over it, so focus and clicks stay in
   * the question: it is drawn at its own address with no script to open it as a modal.
   */
  isInert?: boolean
  /** The signed-in person; only an editor-in-chief gets the banners, which lead into Nastavení. */
  person: PanelPerson
  /** The name in the top bar on a phone: the section, or the issue on its detail. */
  title: string
  /** Messages the previous request left for this page. */
  toasts?: readonly ToastMessage[]
}

/* The toast stands 18 px above the window's bottom edge and 18 px from the page's left edge,
   beside the panel until the page stops widening (`11f`, `33a`); on a phone, with no panel,
   16 px from the window's edge. */
const TOAST_OFFSET = 18
const PHONE_TOAST_INSET = 16

/* The tallest toast the app draws, three lines: a message on two and its detail line (`11f`), or
   a toast with an action whose message takes three beside its close button at 390 px (`11g`). */
const TALLEST_TOAST = 83

/* The tallest pair that can stand at once (`32e`): that toast, the 8 px of `vdm-toast-stack`, and
   above it the tallest toast of a failed page change, a write's on two lines (`32c`). */
const TALLEST_TOAST_PAIR = TALLEST_TOAST + 8 + 63

/*
 * The toast of a failed page change is drawn in the browser into a page the server drew without
 * one, so the page and the slot read it from the DOM and take the same room.
 */
const HAS_PAGE_CHANGE_FAILURE = `&:has([${PAGE_CHANGE_FAILURE_ATTRIBUTE}])`

/*
 * A page drawn with a toast ends with room for it until the next load, whatever the toast and
 * even once it left: the page's usual bottom padding, the toast, and its offset from the window's
 * edge (`11f`, 8oz79qvl). The toast is its own spacer, so its height is never guessed: it stands
 * last in the page, `sticky` 18 px above the window's edge, and the page's bottom padding moves
 * above it. Scrolled to the end, it is where `fixed` would have put it, with the last content
 * the usual 40 / 32 px above it.
 */
const MAIN_WITH_TOAST = {
  paddingBottom: `${TOAST_OFFSET}px`,
  [PHONE]: { paddingBottom: `${TOAST_OFFSET}px` },
}

/* The shared page column, and the room for a toast of a failed page change drawn in the
   browser. */
const mainStyle = css({ ...PAGE_COLUMN, [HAS_PAGE_CHANGE_FAILURE]: MAIN_WITH_TOAST })

const mainWithToastStyle = css(MAIN_WITH_TOAST)

/*
 * The padding above the toast adds to the page's gap up to its usual bottom padding; it is
 * padding rather than margin so that the `auto` margin can take the rest of a page shorter than
 * the window, where `sticky` alone would leave the toast right under the last content instead of
 * 18 px above the window's edge. The page fills the window's height (the grid of `AppShell`), so the slot
 * then stands at its bottom. The inline margins pull it from the page's padding to the toast's own
 * offset, 18 px from the page's edges, at most the page's width less those 18 px on each side
 * (`33a`). `alignSelf: start` keeps it as wide as its toast. It lets taps through; a toast with an
 * action or a close button takes them back (`zulb5phd`, `11g`).
 */
const TOAST_SLOT = {
  alignSelf: 'start',
  bottom: `${TOAST_OFFSET}px`,
  marginBlockStart: 'auto',
  marginInline: `${TOAST_OFFSET - PAGE.inline}px`,
  paddingBlockStart: `${PAGE.bottom - PAGE.gap}px`,
  pointerEvents: 'none',
  position: 'sticky',
  zIndex: 'var(--z-notification)',
  [PHONE]: {
    marginInline: `${PHONE_TOAST_INSET - PHONE_PAGE.inline}px`,
    paddingBlockStart: `${PHONE_PAGE.bottom - PHONE_PAGE.gap}px`,
  },
}

const toastSlotStyle = css(TOAST_SLOT)

/* With no toast, the slot holds only the empty live regions, which must be there before a
   message is put into them; the margin takes back the gap it would add. */
const emptyToastSlotStyle = css({
  marginBlockStart: `-${PAGE.gap}px`,
  [PHONE]: { marginBlockStart: `-${PHONE_PAGE.gap}px` },
  [HAS_PAGE_CHANGE_FAILURE]: TOAST_SLOT,
})

/* Focus scrolls clear of a toast too (WCAG 2.2, 2.4.11). `scroll-padding` cannot read the
   toast's height, so it takes the tallest toast's room, which `11f` allows: more, never less. */
function scrollPadding(root: string, toastHeight: number): string {
  return (
    `${root} { scroll-padding-bottom: ${toastHeight + TOAST_OFFSET + PAGE.bottom}px }` +
    ` ${PHONE} { ${root} { scroll-padding-bottom: ${toastHeight + TOAST_OFFSET + PHONE_PAGE.bottom}px } }`
  )
}

const HAS_FAILURE_ROOT = `html:has([${PAGE_CHANGE_FAILURE_ATTRIBUTE}])`

/* The server's toast, and the pair's room while the browser draws the toast of a failed page
   change above it (`32e`), whether or not the server's is still in sight. */
const TOAST_SCROLL_PADDING =
  scrollPadding('html', TALLEST_TOAST) + scrollPadding(HAS_FAILURE_ROOT, TALLEST_TOAST_PAIR)

/* The same room once the browser draws the toast of a failed page change on a page without one. */
const FAILURE_SCROLL_PADDING = scrollPadding(HAS_FAILURE_ROOT, TALLEST_TOAST)

/**
 * A screen of the app on the shared shell (`@vednemesicnik/ui/app-shell`): the panel on the
 * left and the page beside it, as every screen from `11` on draws it, with the banners of an
 * editor-in-chief over the page and the toasts under it.
 */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let toasts = handle.props.toasts ?? []
    let hasToast = toasts.length > 0
    let { active, person } = handle.props

    return (
      <AppShell
        isInert={handle.props.isInert}
        panel={(isMenu) =>
          isMenu ? (
            <>
              <Panel active={active} isMenu person={person} />
              {/* While the menu is open, everything outside it is `inert`, so the sentence of a
                  page change started here is said from inside it (`32a`). */}
              <span
                class="vdm-sr-only"
                role="status"
                {...{ [PAGE_CHANGE_STATUS_ATTRIBUTE]: '' }}
              ></span>
            </>
          ) : (
            <Panel active={active} person={person} />
          )
        }
        title={handle.props.title}
      >
        <main mix={hasToast ? [mainStyle, mainWithToastStyle] : mainStyle}>
          {person.isEditor ? (
            <>
              <AccountBanner {...handle.props.driveAccount} isOnSettings={active === 'settings'} />
              <JobsBanner />
            </>
          ) : null}
          {handle.props.children}
          <div mix={hasToast ? toastSlotStyle : emptyToastSlotStyle}>
            <style>{hasToast ? TOAST_SCROLL_PADDING : FAILURE_SCROLL_PADDING}</style>
            <Toasts isUnderDialog={handle.props.isInert === true} messages={toasts} />
          </div>
        </main>
      </AppShell>
    )
  }
}
