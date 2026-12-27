import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { AppShell } from '@vednemesicnik/ui/public/app-shell/component.tsx'
import { PAGE_COLUMN, WIDE_PAGE_COLUMN } from '@vednemesicnik/ui/public/page-column.ts'
import { TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'

import type { Board } from '../../data/boards.server.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { Panel } from '../panel/component.tsx'

export type LayoutProps = {
  /** The path of the panel's item the page belongs to; none for a page of no item. */
  activePath?: string
  /** The boards whose group the person is in, for the panel. */
  boards: readonly Board[]
  children?: RemixNode
  /**
   * Takes the page out of reach while a dialog stands over it at its own address (`20b`), so
   * focus and clicks stay in the dialog with no script to open it as a modal.
   */
  isInert?: boolean
  /** The page takes the whole area beside the panel, as a board does (`11a`). */
  isWide?: boolean
  /** The page's own address, where a refused form drew it at one that takes only that form. */
  pageHref?: string
  person: SignedInPerson
  /** The name in the top bar on a phone. */
  title: string
  /** The report the previous request left for this page. */
  toast?: PageToast
}

/* Room for the tallest toast: a new administrator with a long address, four lines on a phone
   320 px wide. The room may be more than the toast, never less. */
const TALLEST_TOAST = 102

const mainStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })
const wideMainStyle = css({ ...WIDE_PAGE_COLUMN, ...TOAST_ROOM })

/** A page of the signed-in: Úkoly's panel beside the page, on the shared shell. */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let {
      activePath,
      boards,
      children,
      isInert,
      isWide = false,
      pageHref,
      person,
      title,
      toast,
    } = handle.props

    return (
      <AppShell
        isInert={isInert}
        panel={(isMenu) => (
          <Panel activePath={activePath} boards={boards} isMenu={isMenu} person={person} />
        )}
        title={title}
      >
        <main mix={isWide ? wideMainStyle : mainStyle}>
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
