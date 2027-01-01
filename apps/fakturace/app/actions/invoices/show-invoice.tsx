import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { renderInvoice } from './render-invoice.tsx'

export const showInvoice = createAction(routes.invoices.detail, {
  middleware: [requireMember()],
  async handler(context) {
    let invoice = await context.get(Repository).getInvoice(context.params.id)
    return invoice === null ? invoiceNotFound() : renderInvoice(context, invoice)
  },
})
