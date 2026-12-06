import type { Handle, RemixNode } from 'remix/component'

import { Panel } from '../panel/component.tsx'
import { Button } from '../public/button/component.tsx'
import { VdmLogo } from '../vdm-logo/component.tsx'
import { Wordmark } from '../wordmark/component.tsx'

export type PanelBrandProps = {
  /** The app's name under the magazine's: _Publikace_, _Účty_. */
  children?: RemixNode
}

/**
 * The panel's head: the magazine's mark and name over the app's, and in the phone's menu
 * _Zavřít_ beside them (`11e`).
 */
export function PanelBrand(handle: Handle<PanelBrandProps>) {
  return () => {
    let { isMenu } = handle.context.get(Panel)

    return (
      <div class="vdm-sidebar__head">
        <div class="vdm-sidebar__brand">
          <VdmLogo size={isMenu ? 28 : 30} />
          <div class="vdm-sidebar__brandtext">
            <Wordmark />
            <span class="vdm-sidebar__product">{handle.props.children}</span>
          </div>
          {/* `method="dialog"` closes the dialog it is in with no script, and the browser
              runtime leaves such a form alone. */}
          {isMenu ? (
            <form class="vdm-sidebar__close" method="dialog">
              <Button emphasis="ghost" size="sm" type="submit">
                Zavřít
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    )
  }
}
