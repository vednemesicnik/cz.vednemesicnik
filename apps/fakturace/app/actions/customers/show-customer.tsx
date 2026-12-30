import { createAction } from 'remix/router'

import { averageDaysToPay, summariseCustomer } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { CustomerDetailPage } from './customer-detail.tsx'
import { customerNotFound } from './customer-not-found.ts'
import { readCustomerRecord } from './customer-record.ts'

/** _Přehled_ of one customer (`Odběratel 1a`–`1e`, `1t`). */
export const showCustomer = createAction(routes.customers.detail, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readCustomerRecord(context.get(Repository), context.params.id)
    if (record === null) return customerNotFound()

    let reference = today()
    let { customer, invoices, plans } = record
    return context.render(
      <CustomerDetailPage
        averageDaysToPay={averageDaysToPay(invoices)}
        customer={customer}
        editor={context.auth.identity}
        invoices={invoices}
        overdue={summariseCustomer(customer, invoices, reference.year, reference).overdue}
        plans={plans}
        today={reference}
      />,
    )
  },
})
