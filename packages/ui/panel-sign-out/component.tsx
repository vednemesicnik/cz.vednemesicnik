import type { Handle } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'

export type PanelSignOutProps = {
  /** The app's sign-out address, which answers `POST` only. */
  action: string
}

/**
 * _Odhlásit se_: a button in a form, never a link, which somebody else's page or a browser
 * fetching ahead could follow. `.vdm-sidebar__form` gives it the look of the panel's rows.
 */
export function PanelSignOut(handle: Handle<PanelSignOutProps>) {
  return () => (
    <form action={handle.props.action} class="vdm-sidebar__form" method="post">
      <CsrfField />
      <button class="vdm-sidebar__link vdm-sidebar__row" type="submit">
        Odhlásit se
      </button>
    </form>
  )
}
