import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { Panel, type PanelSection } from '../panel/component.tsx'

export type LayoutProps = {
  active: PanelSection
  children?: RemixNode
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`20b`), so
   * focus and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
  /** The page's own address, where a refused form drew it at one that takes only that form. */
  pageHref?: string
  person: SignedInPerson
  /** The name in the top bar on a phone. */
  title: string
  /** The report the previous request left for this page. */
  toast?: PageToast
}

/* Room for the tallest toast: a link removed with an 80-character label, five lines beside
   _Vrátit_ and the close button on a phone 320 px wide, 122 px. The room may be more than the
   toast, never less. */
const TALLEST_TOAST = 122

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

/** A page of the signed-in: Portál's panel beside the page, on the shared shell. */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let { active, children, isInert, pageHref, person, title, toast } = handle.props

    return (
      <AppShell
        isInert={isInert}
        panel={(isMenu) => <Panel active={active} isMenu={isMenu} person={person} />}
        title={title}
      >
        <main mix={mainStyle}>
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
