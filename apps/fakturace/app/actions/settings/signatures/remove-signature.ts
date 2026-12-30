import { roleLost, rowIdParam } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import type { SignaturesDependencies } from './dependencies.ts'

/** The question before somebody's signature is removed, over the page (`9n`). */
export function createAskRemoveSignatureAction({
  renderSettings,
}: Pick<SignaturesDependencies, 'renderSettings'>) {
  return createAction(routes.settings.signatures.askRemove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let repository = context.get(Repository) as InvoiceRepository
      let id = rowIdParam(context.params.id)
      let person = id === null ? null : await repository.getPerson(id)
      if (person === null || person.signature === null) {
        return redirect(routes.settings.index.href(), 303)
      }

      let { signingPersonId } = await repository.getSettings()
      return renderSettings(context, context.auth.identity, {
        question: { isSigner: person.id === signingPersonId, kind: 'signature', person },
      })
    },
  })
}

/**
 * Its _Odebrat podpis_. The appointment stays, and so does the image: the invoices issued with it
 * print it, and the nightly sweep deletes one that nothing prints (`jobs/session-sweep.server.ts`).
 */
export const removeSignature = createAction(routes.settings.signatures.remove, {
  middleware: [requireAdministrator()],
  async handler(context) {
    let id = rowIdParam(context.params.id)
    if (id !== null) {
      let repository = context.get(Repository) as InvoiceRepository
      let isRemoved = await repository.removeSignature(context.auth.identity.email, id)
      if (!isRemoved) return roleLost(context, routes.invoices.index.href())
      flashToast(context, { message: 'Podpis odebrán', tone: 'neutral' })
    }
    return redirect(routes.settings.index.href(), 303)
  },
})
