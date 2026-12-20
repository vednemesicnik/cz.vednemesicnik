import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { RunningVersionKey } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { Panel as SharedPanel } from '@vednemesicnik/ui/public/panel/component.tsx'
import { PanelBrand } from '@vednemesicnik/ui/public/panel-brand/component.tsx'
import { PanelFoot } from '@vednemesicnik/ui/public/panel-foot/component.tsx'
import { PanelItem } from '@vednemesicnik/ui/public/panel-item/component.tsx'
import { PanelManual } from '@vednemesicnik/ui/public/panel-manual/component.tsx'
import { PanelNav } from '@vednemesicnik/ui/public/panel-nav/component.tsx'
import { PanelSeparator } from '@vednemesicnik/ui/public/panel-separator/component.tsx'
import { PanelSignOut } from '@vednemesicnik/ui/panel-sign-out/component.tsx'
import { PanelUser } from '@vednemesicnik/ui/public/panel-user/component.tsx'
import { PanelVersion } from '@vednemesicnik/ui/public/panel-version/component.tsx'

import type { SignedInAdministrator } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'

/** The section a page belongs to. */
export type PanelSection = 'requests' | 'settings'

export type PanelProps = {
  active: PanelSection
  administrator: SignedInAdministrator
  isMenu?: boolean
  /** The requests waiting, after _Žádosti o účet_ in the ink of attention (`20b`). */
  waiting: number
}

/**
 * Žádosti's panel, as `Panel.dc.html` draws it: the magazine's mark and name over _Žádosti_, the
 * sections with a line before _Nastavení_, and in the foot the signed-in administrator with
 * _Odhlásit se_, _Manuál_ and, last, the version that runs, as the design system's sidebar gives
 * every app's panel (2h61bu5l, `30a`).
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { active, administrator, isMenu, waiting } = handle.props

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Žádosti</PanelBrand>
        <PanelNav>
          <PanelItem
            count={waiting}
            href={routes.admin.requests.index.href()}
            isActive={active === 'requests'}
          >
            Žádosti o účet
          </PanelItem>
          <PanelSeparator />
          <PanelItem href={routes.admin.settings.href()} isActive={active === 'settings'}>
            Nastavení
          </PanelItem>
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={administrator.displayName} email={administrator.email} />
          <PanelSignOut action={routes.admin.signOut.href()} />
          <PanelManual />
          <PanelVersion version={getContext().get(RunningVersionKey)} />
        </PanelFoot>
      </SharedPanel>
    )
  }
}
