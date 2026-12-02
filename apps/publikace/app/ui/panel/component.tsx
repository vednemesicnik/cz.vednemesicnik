import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'

import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { ProofreadingCount } from '../../middleware/proofreading-count.server.ts'
import { ReviewCount } from '../../middleware/review-count.server.ts'
import { RunningVersionKey } from '../../middleware/running-version.server.ts'
import { routes } from '../../routes.ts'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { Panel as SharedPanel } from '@vednemesicnik/ui/panel/component.tsx'
import { PanelBrand } from '@vednemesicnik/ui/panel-brand/component.tsx'
import { PanelFoot } from '@vednemesicnik/ui/panel-foot/component.tsx'
import { PanelItem } from '@vednemesicnik/ui/panel-item/component.tsx'
import { PanelNav } from '@vednemesicnik/ui/panel-nav/component.tsx'
import { PanelSeparator } from '@vednemesicnik/ui/panel-separator/component.tsx'
import { PanelSignOut } from '@vednemesicnik/ui/panel-sign-out/component.tsx'
import { PanelUser } from '@vednemesicnik/ui/panel-user/component.tsx'
import { versionLink } from './version-link.ts'

/** `null` on a page that belongs to no section: the refusal of `10d`. */
export type PanelSection = 'issues' | 'proofreading' | 'review' | 'settings' | null

export type PanelPerson = {
  displayName: string
  email: string
  isEditor: boolean
  isProofreader: boolean
}

export type PanelProps = {
  /** The section the page belongs to, drawn as the active item. */
  active: PanelSection
  /**
   * The panel as the phone's menu over the whole screen (`11e`), inside the `<dialog>` the top
   * bar opens: rows of 44 px and _Zavřít_ in the row of the mark.
   */
  isMenu?: boolean
  /** The signed-in person, drawn in the foot; their roles decide the sections (`10d`). */
  person: PanelPerson
}

/* The line's own gap spaces the icon, as `Panel.dc.html` draws it, so the mark's margin goes. */
const versionStyle = css({ '& svg': { marginLeft: 0 } })

/**
 * The sidebar, as `Panel.dc.html` draws it: the magazine's mark and name over _Publikace_, the
 * sections of the app, and in the foot the signed-in person with _Odhlásit se_ and, last, the
 * version that runs (`31a`): _Verze ‹1.1.1›_ or _Verze ‹commit›_ linking to GitHub in a new tab,
 * or _Vývojové prostředí_ outside production.
 *
 * A proofreader who is not an editor-in-chief has one section, _Korektura_, and none of the others,
 * not even greyed out: they never open them (`10d`). An editor-in-chief has _Korektura_ after _Ke
 * kontrole_.
 *
 * The parts are the shared panel's (`@vednemesicnik/ui/panel`); _Odhlásit se_ posts to
 * `/sign-out` (`03`, rozhodnuto 17. 11. 2026). _Ke kontrole_
 * carries the number of its cards, read from the request the panel is drawn in, and none when
 * the queue is empty. _Korektura_ carries the articles waiting for a proofreader, only for a
 * proofreader: the handover waits on them, not on the editors-in-chief (`15b`).
 */
export function Panel(handle: Handle<PanelProps>) {
  return () => {
    let { active, isMenu = false, person } = handle.props
    let reviewCount = getContext().get(ReviewCount)
    let proofreadingCount = getContext().get(ProofreadingCount)
    let version = getContext().get(RunningVersionKey)
    let link = version === null ? null : versionLink(version)
    let proofreading = (
      <PanelItem
        count={person.isProofreader ? proofreadingCount : 0}
        href={routes.proofreading.index.href()}
        isActive={active === 'proofreading'}
      >
        Korektura
      </PanelItem>
    )

    return (
      <SharedPanel isMenu={isMenu}>
        <PanelBrand>Publikace</PanelBrand>
        <PanelNav>
          {person.isEditor ? (
            <>
              <PanelItem href={routes.home.href()} isActive={active === 'issues'}>
                Vydání
              </PanelItem>
              <PanelItem
                count={reviewCount}
                href={routes.review.index.href()}
                isActive={active === 'review'}
              >
                Ke kontrole
              </PanelItem>
              {proofreading}
              <PanelSeparator />
              <PanelItem href={routes.settings.index.href()} isActive={active === 'settings'}>
                Nastavení
              </PanelItem>
            </>
          ) : (
            proofreading
          )}
        </PanelNav>
        <PanelFoot>
          <PanelUser displayName={person.displayName} email={person.email} />
          <PanelSignOut action={routes.auth.signOut.href()} />
          {link !== null ? (
            <a
              class="vdm-sidebar__version"
              href={link.href}
              mix={versionStyle}
              rel="noopener"
              target="_blank"
            >
              {tied`Verze ${link.value}`}
              <NewTabMark />
            </a>
          ) : version?.kind === 'development' ? (
            <span class="vdm-sidebar__version">{tied`Vývojové prostředí`}</span>
          ) : null}
        </PanelFoot>
      </SharedPanel>
    )
  }
}
