import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/app-shell/component.tsx'
import { PAGE, PAGE_COLUMN, PHONE, PHONE_PAGE } from '@vednemesicnik/ui/page-column.ts'
import { Toast, type ToastTone } from '@vednemesicnik/ui/public/toast/component.tsx'
import { ToastAlerts } from '@vednemesicnik/ui/public/toast-alerts/component.tsx'
import { ToastClose } from '@vednemesicnik/ui/public/toast-close/component.tsx'
import { ToastStack } from '@vednemesicnik/ui/public/toast-stack/component.tsx'
import { ToastStatuses } from '@vednemesicnik/ui/public/toast-statuses/component.tsx'
import { ToastText } from '@vednemesicnik/ui/public/toast-text/component.tsx'

import type { SignedInAdministrator } from '../../middleware/auth.server.ts'
import { Panel, type PanelSection } from '../panel/component.tsx'

/**
 * The one-line report a request leaves for the page after it (`20l`, `20n`, `20p`): a neutral one
 * leaves by itself, an error one stays with its close button until the next load.
 */
export type PageToast = { message: string; tone: ToastTone }

export type LayoutProps = {
  active: PanelSection
  administrator: SignedInAdministrator
  children?: RemixNode
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`20k`), so
   * focus and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
  /** The name in the top bar on a phone. */
  title: string
  /** The report the previous request left for this page. */
  toast?: PageToast
  /** The requests waiting, for the panel's count. */
  waiting: number
}

/* The toast stands 18 px above the window's bottom edge and from the page's left edge; on a
   phone 16 px from the window's edge, as Publikace's (`11f`). */
const TOAST_OFFSET = 18
const PHONE_TOAST_INSET = 16

/* Room for the tallest toast: Účty's, the error toasts after a decision and after _Poslat
   znovu_, take three lines at most on a phone (`20p`), as Publikace's tallest does (`11f`). The
   room may be more than the toast, never less. */
const TALLEST_TOAST = 83

const mainStyle = css(PAGE_COLUMN)

/* The page keeps room for the toast until the next load, even once it left (8oz79qvl): the toast
   is its own spacer, `sticky` at the page's end, and the page's bottom padding moves above it. */
const mainWithToastStyle = css({
  paddingBottom: `${TOAST_OFFSET}px`,
  [PHONE]: { paddingBottom: `${TOAST_OFFSET}px` },
})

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

/* With no toast the slot holds only the empty live region, which must be in the page before a
   message is put into it, or a screen reader skips it; the margin takes back the gap it adds. */
const emptyToastSlotStyle = css({
  marginBlockStart: `-${PAGE.gap}px`,
  [PHONE]: { marginBlockStart: `-${PHONE_PAGE.gap}px` },
})

/* Focus scrolls clear of the toast (WCAG 2.2, 2.4.11), as in Publikace. */
const TOAST_SCROLL_PADDING =
  `html { scroll-padding-bottom: ${TALLEST_TOAST + TOAST_OFFSET + PAGE.bottom}px }` +
  ` ${PHONE} { html { scroll-padding-bottom: ${TALLEST_TOAST + TOAST_OFFSET + PHONE_PAGE.bottom}px } }`

/** A screen of the administrators: Účty's panel beside the page, on the shared shell. */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let { active, administrator, children, isInert, title, toast, waiting } = handle.props

    return (
      <AppShell
        isInert={isInert}
        panel={(isMenu) => (
          <Panel active={active} administrator={administrator} isMenu={isMenu} waiting={waiting} />
        )}
        title={title}
      >
        <main mix={toast === undefined ? mainStyle : [mainStyle, mainWithToastStyle]}>
          {children}
          <div mix={toast === undefined ? emptyToastSlotStyle : toastSlotStyle}>
            {toast === undefined ? null : <style>{TOAST_SCROLL_PADDING}</style>}
            <ToastStack>
              <ToastAlerts>
                {toast?.tone === 'error' ? (
                  <Toast tone="error">
                    <ToastText>{toast.message}</ToastText>
                    <ToastClose />
                  </Toast>
                ) : null}
              </ToastAlerts>
              <ToastStatuses>
                {toast?.tone === 'neutral' ? (
                  <Toast isLeaving tone="neutral">
                    <ToastText>{toast.message}</ToastText>
                  </Toast>
                ) : null}
              </ToastStatuses>
            </ToastStack>
          </div>
        </main>
      </AppShell>
    )
  }
}
