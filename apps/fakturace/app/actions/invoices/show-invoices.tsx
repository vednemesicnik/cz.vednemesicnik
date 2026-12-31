import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { routes } from '../../routes.ts'
import { readInvoiceListView } from '../../ui/invoice-list-address.ts'
import { renderInvoices } from './render-invoices.tsx'

export const showInvoices = createAction(routes.invoices.index, {
  middleware: [requireMember()],
  handler(context) {
    return renderInvoices(context, readInvoiceListView(context.url.searchParams))
  },
})
