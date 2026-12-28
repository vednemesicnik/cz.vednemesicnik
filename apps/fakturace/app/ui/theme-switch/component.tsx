import { getContext } from 'remix/middleware/async-context'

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
 * following-the-system state — see `theme.ts`, which is also where the three labels live,
 * because the rozcestník names the chosen one too.
 */

export function ThemeSwitch() {
  return () => (
    <PreferenceSwitch
      current={getContext().get(Theme) ?? 'system'}
      label="Vzhled aplikace"
      options={THEME_OPTIONS}
      preference="theme"
      subject="Vzhled"
    />
  )
}
