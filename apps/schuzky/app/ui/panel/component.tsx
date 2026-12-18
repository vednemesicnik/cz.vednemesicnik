import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { RunningVersionKey } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { PanelSignOut } from '@vednemesicnik/ui/panel-sign-out/component.tsx'
import { Panel as SharedPanel } from '@vednemesicnik/ui/public/panel/component.tsx'
import { PanelBrand } from '@vednemesicnik/ui/public/panel-brand/component.tsx'
import { PanelFoot } from '@vednemesicnik/ui/public/panel-foot/component.tsx'
import { PanelItem } from '@vednemesicnik/ui/public/panel-item/component.tsx'
import { PanelManual } from '@vednemesicnik/ui/public/panel-manual/component.tsx'
import { PanelNav } from '@vednemesicnik/ui/public/panel-nav/component.tsx'
import { PanelSeparator } from '@vednemesicnik/ui/public/panel-separator/component.tsx'
import { PanelUser } from '@vednemesicnik/ui/public/panel-user/component.tsx'
import { PanelVersion } from '@vednemesicnik/ui/public/panel-version/component.tsx'

import { ARCHIVE_TITLE } from '../../domain/overview.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { CurrentMeetingsKey } from '../../middleware/current-meetings.server.ts'
import { routes } from '../../routes.ts'

/** The section a page belongs to. */
export type PanelSection = 'archive' | 'meetings' | 'settings'

export type PanelProps = {
  active: PanelSection
  isMenu?: boolean
  user: SignedInUser
}

/**
 * Schůzky's panel, as `Panel.dc.html` draws it: the magazine's mark and name over _Schůzky_, the
 * meetings with how many wait on the user, the archive, a line and _Nastavení_ for an
 * administrator alone, and in the foot the signed-in user
 * with _Odhlásit se_, _Manuál_ and, last, the version that runs (`30a`).
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { active, isMenu, user } = handle.props

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Schůzky</PanelBrand>
        <PanelNav>
          <PanelItem
            count={getContext().get(CurrentMeetingsKey)?.waiting ?? 0}
            href={routes.home.href()}
            isActive={active === 'meetings'}
          >
            Schůzky
          </PanelItem>
          <PanelItem href={routes.archive.href()} isActive={active === 'archive'}>
            {ARCHIVE_TITLE}
          </PanelItem>
          {user.isAdmin ? (
            <>
              <PanelSeparator />
              <PanelItem href={routes.settings.index.href()} isActive={active === 'settings'}>
                Nastavení
              </PanelItem>
            </>
          ) : null}
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={user.displayName} email={user.email} />
          <PanelSignOut action={routes.signOut.href()} />
          <PanelManual />
          <PanelVersion version={getContext().get(RunningVersionKey)} />
        </PanelFoot>
      </SharedPanel>
    )
  }
}
