import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'

import { AccountBanner } from '../account-banner/component.tsx'
import type { AdminFrame } from '../admin-frame.ts'
import { Panel, type PanelSection } from '../panel/component.tsx'
import { TALLEST_TOAST } from '../tallest-toast.ts'

export type LayoutProps = {
  active: PanelSection
  children?: RemixNode
  frame: AdminFrame
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`20k`), so
   * focus and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
  /** The page's own address, where it is drawn at one that takes only a form. */
  pageHref?: string
  /** The name in the top bar on a phone. */
  title: string
  /** The report the previous request left for this page. */
  toast?: PageToast
}

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

/** A screen of the administration: Žádosti's panel beside the page, on the shared shell. */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let { active, children, frame, isInert, pageHref, title, toast } = handle.props

    return (
      <AppShell
        isInert={isInert}
        panel={(isMenu) => <Panel active={active} frame={frame} isMenu={isMenu} />}
        title={title}
      >
        <main mix={mainStyle}>
          <AccountBanner />
          {children}
          <PageToasts
            isUnderDialog={isInert}
            pageHref={pageHref}
            tallest={TALLEST_TOAST}
            toast={toast}
          />
        </main>
      </AppShell>
    )
  }
}
