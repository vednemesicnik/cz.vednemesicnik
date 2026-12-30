import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { formText } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { readIssuerLabel } from '../../domain/invoice.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { ISSUER_LABEL_FIELD } from './issuer-label-dialog.tsx'
import { renderSignature } from './render-signature.tsx'

/** The choice of the word before the person's name, over _Váš podpis_ (`9i`). */
export const askIssuerLabel = createAction(routes.signature.askIssuerLabel, {
  middleware: [requireMember()],
  handler: (context) => renderSignature(context, { isAskingLabel: true }),
})

/** Its _Uložit_: the word goes to the person's row. Anything but the two words is the default one. */
export const saveIssuerLabel = createAction(routes.signature.saveIssuerLabel, {
  middleware: [requireMember()],
  async handler(context) {
    let label = readIssuerLabel(formText(context, ISSUER_LABEL_FIELD))
    await context.get(Repository).savePersonIssuerLabel(context.auth.identity.id, label)
    flashToast(context, { message: 'Změna uložena', tone: 'neutral' })
    return redirect(routes.signature.index.href(), 303)
  },
})
