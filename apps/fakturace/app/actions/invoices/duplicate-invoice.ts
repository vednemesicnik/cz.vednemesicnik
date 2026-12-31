import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'

export const duplicateInvoice = createAction(routes.invoices.duplicate, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let copy = await repository.duplicateInvoice(invoice.id, context.auth.identity)
    return redirect(routes.invoices.edit.href({ id: copy.id }), 303)
  },
})
