import { createAction } from 'remix/router'

import { readIssuerLabel } from '../../domain/invoice.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { storedPreference, unknownPreference } from '../preference-answer.ts'

/**
 * The choice that applies on the click: the word a person's documents are issued under, on their
 * row. It validates nothing, so the keys it writes are a closed set.
 */
export const savePreference = createAction(routes.signature.preference, {
  middleware: [requireMember()],
  async handler(context) {
    if (context.formData.get('preference') !== 'issuer-label') return unknownPreference()

    let value = String(context.formData.get('value') ?? '')
    await context
      .get(Repository)
      .savePersonIssuerLabel(context.auth.identity.id, readIssuerLabel(value))
    return storedPreference(context.request, { back: routes.signature.index.href() })
  },
})
