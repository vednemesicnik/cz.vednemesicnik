import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { Toast } from '@vednemesicnik/ui/public/toast/component.tsx'
import { ToastAlerts } from '@vednemesicnik/ui/public/toast-alerts/component.tsx'
import { ToastClose } from '@vednemesicnik/ui/public/toast-close/component.tsx'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'
import { ToastSlot } from '@vednemesicnik/ui/public/toast-slot/component.tsx'
import { ToastStack } from '@vednemesicnik/ui/public/toast-stack/component.tsx'
import { ToastStatuses } from '@vednemesicnik/ui/public/toast-statuses/component.tsx'
import { ToastText } from '@vednemesicnik/ui/public/toast-text/component.tsx'

import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { Panel, type PanelSection } from '../panel/component.tsx'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

export type LayoutProps = {
  active: PanelSection
  children?: RemixNode
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`20b`), so
   * focus and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
  person: SignedInPerson
  /** The name in the top bar on a phone. */
  title: string
  /** The report the previous request left for this page. */
  toast?: PageToast
}

/* Room for the tallest toast: the role lost, two lines on a phone 320 px wide. The room may be
   more than the toast, never less. */
const TALLEST_TOAST = 83

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

/** A page of the signed-in: Portál's panel beside the page, on the shared shell. */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let { active, children, isInert, person, title, toast } = handle.props

    return (
      <AppShell
        isInert={isInert}
        panel={(isMenu) => <Panel active={active} isMenu={isMenu} person={person} />}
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
