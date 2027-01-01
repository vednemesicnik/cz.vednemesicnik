import type { RemixNode } from 'remix/component'

import { averageDaysToPay, summariseCustomer } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import { type PageContext, repositoryOf } from '../page-context.ts'
import { CustomerDetailPage } from './customer-detail.tsx'
import { customerNotFound } from './customer-not-found.ts'
import { readCustomerRecord } from './customer-record.ts'

/** Draws _Přehled_ of a customer, with the dialog asked for on it. */
export async function renderCustomer(
  context: PageContext,
  id: string,
  { dialog, status = 200 }: { dialog?: RemixNode; status?: number } = {},
): Promise<Response> {
  let record = await readCustomerRecord(repositoryOf(context), id)
  if (record === null) return customerNotFound()

  let reference = today()
  let { customer, invoices, plans } = record
  return context.render(
    <CustomerDetailPage
      averageDaysToPay={averageDaysToPay(invoices)}
      customer={customer}
      dialog={dialog}
      editor={context.auth.identity}
      invoices={invoices}
      overdue={summariseCustomer(customer, invoices, reference.year, reference).overdue}
      plans={plans}
      today={reference}
    />,
    { status },
  )
}
