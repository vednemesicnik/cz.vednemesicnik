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

import { myTasks } from '../../auth/membership.server.ts'
import type { Board } from '../../data/boards.server.ts'
import { boardsOfMyTasks } from '../../domain/my-tasks.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'

export type PanelProps = {
  /** The path of the item the page belongs to; none for a page of no item. */
  activePath?: string
  /** The boards whose group the person is in; the closed ones have no item. */
  boards: readonly Board[]
  isMenu?: boolean
  person: SignedInPerson
}

/**
 * Úkoly's panel, as `Panel.dc.html` draws it: the magazine's mark and name over _Úkoly_, the
 * overview, _Moje úkoly_ with how many there are, the person's open boards, _Nastavení_ for an
 * administrator alone, and in the foot the signed-in person with _Odhlásit se_, the manual and the
 * version that runs.
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { activePath, boards, isMenu, person } = handle.props
    let open = boardsOfMyTasks(boards)
    let my = routes.my.href()
    let settings = routes.settings.index.href()

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Úkoly</PanelBrand>
        <PanelNav>
          <PanelItem href={routes.home.href()} isActive={activePath === routes.home.href()}>
            Přehled
          </PanelItem>
          <PanelItem count={myTasks(getContext()).length} href={my} isActive={activePath === my}>
            Moje úkoly
          </PanelItem>
          {open.length === 0 ? null : <PanelSeparator />}
          {open.map(({ key, name }) => {
            let href = routes.board.href({ key })
            return (
              <PanelItem href={href} isActive={activePath === href}>
                {name}
              </PanelItem>
            )
          })}
          {person.isAdmin ? (
            <>
              <PanelSeparator />
              <PanelItem href={settings} isActive={activePath === settings}>
                Nastavení
              </PanelItem>
            </>
          ) : null}
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={person.displayName} email={person.email} />
          <PanelSignOut action={routes.signOut.href()} />
          <PanelManual />
          <PanelVersion version={getContext().get(RunningVersionKey)} />
        </PanelFoot>
      </SharedPanel>
    )
  }
}
