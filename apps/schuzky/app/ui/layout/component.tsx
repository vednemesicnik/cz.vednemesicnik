import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { GROWING_PAGE_COLUMN, PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'

import { TALLEST_TOAST } from '../tallest-toast.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { AccountBanner } from '../account-banner/component.tsx'
import { JobsBanner } from '../jobs-banner/component.tsx'
import { Panel, type PanelSection } from '../panel/component.tsx'

export type LayoutProps = {
  active: PanelSection
  children?: RemixNode
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`16b`), so
   * focus and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
  /** The page's own address, where a refused form drew it at one that takes only that form. */
  pageHref?: string
  /** The name in the top bar on a phone. */
  title: string
  /** A page as wide as its widest block, up to the area beside the panel (`31a`). */
  isGrowing?: boolean
  /** The report the previous request left for this page. */
  toast?: PageToast
  user: SignedInUser
}

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

/* The meeting's page grows with its overview of votes (`31a`). */
const growingMainStyle = css({ ...GROWING_PAGE_COLUMN, ...TOAST_ROOM })

/**
 * A page of the signed-in: Schůzky's panel beside the page, on the shared shell, and above the page
 * an administrator's banners of the app's account and of the background jobs.
 */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let {
      active,
      children,
      isGrowing = false,
      isInert,
      pageHref,
      title,
      toast,
      user,
    } = handle.props

    return (
      <AppShell
        isInert={isInert}
        panel={(isMenu) => <Panel active={active} isMenu={isMenu} user={user} />}
        title={title}
      >
        <main mix={isGrowing ? growingMainStyle : mainStyle}>
          <AccountBanner />
          <JobsBanner />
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
