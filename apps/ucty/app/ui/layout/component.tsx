import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AppShell } from '@vednemesicnik/ui/app-shell/component.tsx'
import { PAGE_COLUMN } from '@vednemesicnik/ui/page-column.ts'

import type { SignedInAdministrator } from '../../middleware/auth.server.ts'
import { Panel, type PanelSection } from '../panel/component.tsx'

export type LayoutProps = {
  active: PanelSection
  administrator: SignedInAdministrator
  children?: RemixNode
  /** The name in the top bar on a phone. */
  title: string
}

const mainStyle = css(PAGE_COLUMN)

/** A screen of the administrators: Účty's panel beside the page, on the shared shell. */
export function Layout(handle: Handle<LayoutProps>) {
  return () => {
    let { active, administrator, children, title } = handle.props

    return (
      <AppShell
        panel={(isMenu) => <Panel active={active} administrator={administrator} isMenu={isMenu} />}
        title={title}
      >
        <main mix={mainStyle}>{children}</main>
      </AppShell>
    )
  }
}
