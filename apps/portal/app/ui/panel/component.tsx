import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { RunningVersionKey } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { PanelSignOut } from '@vednemesicnik/ui/panel-sign-out/component.tsx'
import { Panel as SharedPanel } from '@vednemesicnik/ui/public/panel/component.tsx'
import { PanelBrand } from '@vednemesicnik/ui/public/panel-brand/component.tsx'
import { PanelFoot } from '@vednemesicnik/ui/public/panel-foot/component.tsx'
import { PanelItem } from '@vednemesicnik/ui/public/panel-item/component.tsx'
import { PanelLink } from '@vednemesicnik/ui/public/panel-link/component.tsx'
import { PanelNav } from '@vednemesicnik/ui/public/panel-nav/component.tsx'
import { PanelSeparator } from '@vednemesicnik/ui/public/panel-separator/component.tsx'
import { PanelUser } from '@vednemesicnik/ui/public/panel-user/component.tsx'
import { PanelVersion } from '@vednemesicnik/ui/public/panel-version/component.tsx'

import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'

/* Served by `serveManual()` above the routes, so it is no entry of `routes`. */
const MANUAL_PATH = '/manual'

/** The section a page belongs to. */
export type PanelSection = 'links' | 'overview' | 'settings'

export type PanelProps = {
  active: PanelSection
  isMenu?: boolean
  person: SignedInPerson
}

/**
 * Portál's panel, as `Panel.dc.html` draws it: the magazine's mark and name over _Portál_, the
 * overview and _Odkazy_ (`15a`), a line and _Nastavení_ for an administrator
 * alone, and in the foot the signed-in person, _Manuál_ in a new tab, _Odhlásit se_ and, last,
 * the version that runs. The manual is a row of the foot rather than an item, since it is no
 * section of the app; `Panel.dc.html` draws no place for it.
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { active, isMenu, person } = handle.props

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Portál</PanelBrand>
        <PanelNav>
          <PanelItem href={routes.home.href()} isActive={active === 'overview'}>
            Přehled
          </PanelItem>
          <PanelItem href={routes.links.index.href()} isActive={active === 'links'}>
            Odkazy
          </PanelItem>
          {person.isAdmin ? (
            <>
              <PanelSeparator />
              <PanelItem href={routes.settings.index.href()} isActive={active === 'settings'}>
                Nastavení
              </PanelItem>
            </>
          ) : null}
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={person.displayName} email={person.email} />
          <PanelLink href={MANUAL_PATH}>Manuál</PanelLink>
          <PanelSignOut action={routes.signOut.href()} />
          <PanelVersion version={getContext().get(RunningVersionKey)} />
        </PanelFoot>
      </SharedPanel>
    )
  }
}
