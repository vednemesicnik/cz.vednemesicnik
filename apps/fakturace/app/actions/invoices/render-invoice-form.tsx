import type { RemixNode } from 'remix/component'

import { checkInvoiceForm, toFormValues } from '../../domain/invoice-form.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { type PageContext, repositoryOf } from '../page-context.ts'
import { InvoiceFormPage } from './invoice-form.tsx'
import { blockingIssue } from './issue-problems.ts'
import { orderNumbersFor } from './order-numbers.ts'

/** Draws the form as it opens on a stored invoice, with the dialog asked for on it. */
export async function renderInvoiceForm(
  context: PageContext,
  invoice: Invoice,
  { dialog, status = 200 }: { dialog?: RemixNode; status?: number } = {},
): Promise<Response> {
  let repository = repositoryOf(context)
  let reader = context.auth.identity
  let [settings, customers, customer, orderNumbers] = await Promise.all([
    repository.getSettings(),
    repository.listCustomers(),
    invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
    orderNumbersFor(repository, invoice.customerId ?? ''),
  ])
  let values = toFormValues(invoice)

  return context.render(
    <InvoiceFormPage
      /* Nothing was refused: what the record lacks is said by `missing`. */
      blockers={[]}
      customers={customers}
      dialog={dialog}
      editor={reader}
      errors={checkInvoiceForm(values, settings, reader)}
      invoice={invoice}
      missing={blockingIssue(invoice, customer, settings, reader)}
      orderNumbers={orderNumbers}
      phase="opened"
      units={settings.units}
      values={values}
    />,
    { status },
  )
}
