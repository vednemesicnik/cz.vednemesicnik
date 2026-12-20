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

import type { AdminFrame } from '../../actions/admin/admin-frame.ts'
import { routes } from '../../routes.ts'

/** The section a page belongs to: a queue by its kind's ID, Settings, or none. */
export type PanelSection = { queue: string } | 'none' | 'settings'

export type PanelProps = {
  active: PanelSection
  frame: AdminFrame
  isMenu?: boolean
}

/**
 * Žádosti's panel, as `Panel.dc.html` draws it: the magazine's mark and name over _Žádosti_, a
 * queue per kind the person decides with its waiting count in the ink of attention (`20x`), for
 * the administrator a line and _Nastavení_, and in the foot the signed-in person with
 * _Odhlásit se_, _Manuál_ and, last, the version that runs, as the design system's sidebar gives
 * every app's panel (2h61bu5l, `30a`).
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { active, frame, isMenu } = handle.props
    let { person, queues } = frame

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Žádosti</PanelBrand>
        <PanelNav>
          {queues.map((queue) => (
            <PanelItem
              count={queue.count}
              href={queue.href}
              isActive={typeof active === 'object' && active.queue === queue.id}
              key={queue.id}
            >
              {queue.label}
            </PanelItem>
          ))}
          {person.access.isAdministrator ? (
            <>
              <PanelSeparator />
              <PanelItem href={routes.admin.settings.index.href()} isActive={active === 'settings'}>
                Nastavení
              </PanelItem>
            </>
          ) : null}
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={person.displayName} email={person.email} />
          <PanelSignOut action={routes.admin.signOut.href()} />
          <PanelManual />
          <PanelVersion version={getContext().get(RunningVersionKey)} />
        </PanelFoot>
      </SharedPanel>
    )
  }
}
