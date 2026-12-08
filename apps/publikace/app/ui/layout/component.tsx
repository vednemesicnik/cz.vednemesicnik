import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { AccountBanner, type AccountBannerProps } from '../account-banner/component.tsx'
import { JobsBanner } from '../jobs-banner/component.tsx'
import { Panel, type PanelPerson, type PanelSection } from '../panel/component.tsx'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { TOAST_ROOM, TOAST_ROOT, toastScrollPadding } from '@vednemesicnik/ui/public/toast-room.ts'
import { ToastSlot } from '@vednemesicnik/ui/public/toast-slot/component.tsx'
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

/* The tallest toast the app draws, three lines: a message on two and its detail line (`11f`), or
   a toast with an action whose message takes three beside its close button at 390 px (`11g`). */
const TALLEST_TOAST = 83

/* The tallest pair that can stand at once (`32e`): that toast, the 8 px of `ToastStack`, and
   above it the tallest toast of a failed page change, a write's on two lines (`32c`). */
const TALLEST_TOAST_PAIR = TALLEST_TOAST + 8 + 63

/* The page column, with the room at its end for a toast in its slot: the server's, or the toast
   of a failed page change the browser draws into a page the server drew without one. */
const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

/* The pair's room while the browser draws the toast of a failed page change above the server's
   (`32e`), whether or not the server's is still in sight. More specific than the slot's own
   room, which the failure alone takes. */
const PAIR_SCROLL_PADDING = toastScrollPadding(
  TALLEST_TOAST_PAIR,
  `${TOAST_ROOT}:has([${PAGE_CHANGE_FAILURE_ATTRIBUTE}])`,
)

/**
 * A screen of the app on the shared shell (`@vednemesicnik/ui/public/app-shell`): the panel on the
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
        <main mix={mainStyle}>
          {person.isEditor ? (
            <>
              <AccountBanner {...handle.props.driveAccount} isOnSettings={active === 'settings'} />
              <JobsBanner />
            </>
          ) : null}
          {handle.props.children}
          <ToastSlot tallest={TALLEST_TOAST}>
            {hasToast ? <style>{PAIR_SCROLL_PADDING}</style> : null}
            <Toasts isUnderDialog={handle.props.isInert === true} messages={toasts} />
          </ToastSlot>
        </main>
      </AppShell>
    )
  }
}
