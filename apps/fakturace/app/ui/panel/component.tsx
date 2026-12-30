import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { RunningVersionKey } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { PanelSignOut } from '@vednemesicnik/ui/panel-sign-out/component.tsx'
import { Panel as SharedPanel } from '@vednemesicnik/ui/public/panel/component.tsx'
import { PanelBrand } from '@vednemesicnik/ui/public/panel-brand/component.tsx'
import { PanelFoot } from '@vednemesicnik/ui/public/panel-foot/component.tsx'
import { PanelFootLink } from '@vednemesicnik/ui/public/panel-foot-link/component.tsx'
import { PanelItem } from '@vednemesicnik/ui/public/panel-item/component.tsx'
import { PanelNav } from '@vednemesicnik/ui/public/panel-nav/component.tsx'
import { PanelSeparator } from '@vednemesicnik/ui/public/panel-separator/component.tsx'
import { PanelUser } from '@vednemesicnik/ui/public/panel-user/component.tsx'
import { PanelVersion } from '@vednemesicnik/ui/public/panel-version/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../layout-editor.ts'

/** The page of the panel on screen; none for a page of no item. */
export type PanelSection = 'customers' | 'invoices' | 'settings' | 'signature'

export type PanelProps = {
  editor: LayoutEditor
  isMenu?: boolean
  section?: PanelSection
}

/**
 * Fakturace's panel, as `Panel.dc.html` draws it. It carries only what the person may open (`2b`):
 * the invoices and the customers for a member of the listed groups, _Nastavení_ for an
 * administrator, and in the foot the member's own _Váš podpis_, which is theirs and not the
 * association's (`9i`), beside the way out and the version that runs.
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { editor, isMenu, section } = handle.props
    let isMember = editor.standing === 'member'

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Fakturace</PanelBrand>
        <PanelNav>
          {isMember ? (
            <>
              <PanelItem href={routes.invoices.index.href()} isActive={section === 'invoices'}>
                {tied`Faktury vydané`}
              </PanelItem>
              <PanelItem href={routes.customers.index.href()} isActive={section === 'customers'}>
                Odběratelé
              </PanelItem>
            </>
          ) : null}
          {isMember && editor.isAdministrator ? <PanelSeparator /> : null}
          {editor.isAdministrator ? (
            <PanelItem href={routes.settings.index.href()} isActive={section === 'settings'}>
              Nastavení
            </PanelItem>
          ) : null}
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={editor.displayName} email={editor.email} />
          {isMember ? (
            <PanelFootLink href={routes.signature.index.href()} isActive={section === 'signature'}>
              {tied`Váš podpis`}
            </PanelFootLink>
          ) : null}
          <PanelSignOut action={routes.auth.signOut.href()} />
          <PanelVersion version={getContext().get(RunningVersionKey)} />
        </PanelFoot>
      </SharedPanel>
    )
  }
}
