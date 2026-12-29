import { getContext } from 'remix/middleware/async-context'

import { routes } from '../../routes.ts'
import { PreferenceSwitch } from '../preference-switch/component.tsx'
import { THEME_OPTIONS, Theme } from '../theme.ts'

/**
 * The theme, as the one preference whose current value comes from the request.
 *
 * `Document` reads it the same way, and for the same reason: the pages that draw this would
 * otherwise each have to remember to pass a colour they have no other interest in.
 *
 * ## The third choice is an absence
 *
 * "Podle systému" posts a value the action does not recognise as a theme, which expires
 * the cookie. Nothing stores the word "system", because the absence of a cookie *is* the
 * following-the-system state — see `theme.ts`.
 */

export function ThemeSwitch() {
  return () => (
    <PreferenceSwitch
      action={routes.signature.preference.href()}
      current={getContext().get(Theme) ?? 'system'}
      label="Vzhled aplikace"
      options={THEME_OPTIONS}
      preference="theme"
      subject="Vzhled"
    />
  )
}
