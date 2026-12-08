import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { Toast, type ToastTone } from '@vednemesicnik/ui/public/toast/component.tsx'
import { ToastAlerts } from '@vednemesicnik/ui/public/toast-alerts/component.tsx'
import { ToastClose } from '@vednemesicnik/ui/public/toast-close/component.tsx'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'
import { ToastSlot } from '@vednemesicnik/ui/public/toast-slot/component.tsx'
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

/* Room for the tallest toast: Účty's, the error toasts after a decision and after _Poslat
   znovu_, take three lines at most on a phone (`20p`), as Publikace's tallest does (`11f`). The
   room may be more than the toast, never less. */
const TALLEST_TOAST = 83

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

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
        <main mix={mainStyle}>
          {children}
          <ToastSlot tallest={TALLEST_TOAST}>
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
          </ToastSlot>
        </main>
      </AppShell>
    )
  }
}
