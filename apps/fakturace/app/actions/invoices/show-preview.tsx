import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { renderPreview } from './render-preview.tsx'

export const showPreview = createAction(routes.invoices.preview, {
  middleware: [requireMember()],
  async handler(context) {
    let invoice = await context.get(Repository).getInvoice(context.params.id)
    return invoice === null ? invoiceNotFound() : renderPreview(context, invoice)
  },
})
