import type { Cookie } from 'remix/cookie'
import { createAction } from 'remix/router'

import { readIssuerLabel } from '../../domain/invoice.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { serializeTheme } from '../../middleware/theme.server.ts'
import { routes } from '../../routes.ts'
import { parseTheme } from '../../ui/theme.ts'
import { storedPreference, unknownPreference } from '../preference-answer.ts'

/**
 * A person's choices that apply on the click: the word their documents are issued under, on their
 * row, and the theme, in a cookie. It validates nothing, so the keys it writes are a closed set.
 */
export function createSavePreferenceAction({ themeCookie }: { themeCookie: Cookie }) {
  return createAction(routes.signature.preference, {
    middleware: [requireMember()],
    async handler(context) {
      let back = routes.signature.index.href()
      let value = String(context.formData.get('value') ?? '')

      switch (context.formData.get('preference')) {
        case 'issuer-label':
          await context
            .get(Repository)
            .savePersonIssuerLabel(context.auth.identity.id, readIssuerLabel(value))
          return storedPreference(context.request, { back })

        /* Anything but the two stored values means "podle systému", which is the absence of a
           cookie, so an unrecognised submission expires it as the third button does. */
        case 'theme':
          return storedPreference(context.request, {
            back,
            headers: { 'Set-Cookie': await serializeTheme(themeCookie, parseTheme(value)) },
          })

        default:
          return unknownPreference()
      }
    },
  })
}
