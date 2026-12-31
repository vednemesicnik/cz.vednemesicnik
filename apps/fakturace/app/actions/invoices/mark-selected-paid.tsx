import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { today } from '../../domain/dates.ts'
import { amountOutstanding, type Invoice, isOutstanding, wasPressed } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceListHref, readInvoiceListView } from '../../ui/invoice-list-address.ts'
import { atInvoices, invoicesAlreadyPaid } from '../../ui/public/plurals.ts'
import type { PageContext } from '../page-context.ts'
import { readPaymentMethod } from './payment-answer.ts'
import { pressed } from './press-key.ts'
import { SELECTED_FIELD } from './public/selected-field.ts'
import { readActDate } from './questions/act-date.ts'
import { BulkPaymentDialog } from './questions/bulk-payment-dialog.tsx'
import type { Refusal } from './questions/refusal.ts'
import { renderInvoices } from './render-invoices.tsx'

async function pickedInvoices(
  repository: InvoiceRepository,
  picked: readonly FormDataEntryValue[],
): Promise<Invoice[]> {
  let ids = [...new Set(picked.map(String))]
  let found = await Promise.all(ids.map((id) => repository.getInvoice(id)))
  return found.filter((invoice) => invoice !== null)
}

function renderBulkPayment(
  context: PageContext,
  invoices: readonly Invoice[],
  { refusal, status }: { refusal?: Refusal; status?: number } = {},
): Promise<Response> {
  let view = readInvoiceListView(context.url.searchParams)
  let owed = invoices.filter(isOutstanding)
  return renderInvoices(context, view, {
    dialog: (
      <BulkPaymentDialog
        invoices={owed}
        pickedCount={invoices.length}
        refusal={refusal}
        today={today()}
        view={view}
      />
    ),
    picked: owed.map((invoice) => invoice.id),
    status,
  })
}

export const askMarkSelectedPaid = createAction(routes.invoices.askMarkSelectedPaid, {
  middleware: [requireMember()],
  async handler(context) {
    let { searchParams } = context.url
    let invoices = await pickedInvoices(
      context.get(Repository),
      searchParams.getAll(SELECTED_FIELD),
    )
    return invoices.length === 0
      ? redirect(invoiceListHref(readInvoiceListView(searchParams)), 303)
      : renderBulkPayment(context, invoices)
  },
})

/**
 * Records a payment of the whole rest on every picked invoice. One that somebody settled meanwhile
 * is skipped, and the toast says how many were.
 */
export const markSelectedPaid = createAction(routes.invoices.markSelectedPaid, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let { formData } = context
    let invoices = await pickedInvoices(repository, formData.getAll(SELECTED_FIELD))

    let actKey = pressed(formData)
    /* Those a press sent twice has already paid count as paid by it. */
    let answered = invoices.filter((invoice) => wasPressed(invoice, actKey))
    let owed = invoices.filter((invoice) => isOutstanding(invoice) && !answered.includes(invoice))
    if (owed.length + answered.length === 0) {
      return renderBulkPayment(context, invoices, { status: 422 })
    }

    let date = readActDate(formData, { label: 'Datum platby', name: 'paidOn' })
    if ('field' in date) {
      let refusal = { ...date, submitted: formData }
      return renderBulkPayment(context, invoices, { refusal, status: 422 })
    }

    let by = authorOf(context.auth.identity)
    let method = readPaymentMethod(formData)
    for (let invoice of owed) {
      let amount = amountOutstanding(invoice)
      await repository.recordPayment(invoice.id, { actKey, amount, method, on: date.on }, by)
    }

    let paidCount = owed.length + answered.length
    let skippedCount = invoices.length - paidCount
    flashToast(context, {
      message:
        skippedCount === 0
          ? tied`Platba se zapsala ${atInvoices(paidCount)}.`
          : tied`Platba se zapsala ${atInvoices(paidCount)}. ${invoicesAlreadyPaid(skippedCount)}.`,
      tone: 'neutral',
    })
    return redirect(invoiceListHref(readInvoiceListView(context.url.searchParams)), 303)
  },
})
