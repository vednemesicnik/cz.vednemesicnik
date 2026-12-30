import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { isRepositoryError } from '../../data/invoice-repository.ts'
import { isDeletable, summariseCustomer } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { customerNotFound } from './customer-not-found.ts'
import { readCustomerRecord } from './customer-record.ts'
import { renderDetails } from './render-details.tsx'

/**
 * _Smazat_ over _Údaje_: the question, or what holds a customer who cannot be deleted
 * (`1o`, `1q`–`1s`).
 */
export const askDelete = createAction(routes.customers.askDelete, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readCustomerRecord(context.get(Repository), context.params.id)
    if (record === null) return customerNotFound()

    let { customer, invoices, plans } = record
    let reference = today()
    let { outstanding, overdue } = summariseCustomer(customer, invoices, reference.year, reference)
    return renderDetails(context, record, {
      draftCount: invoices.filter((invoice) => invoice.status === 'draft').length,
      invoiceCount: invoices.length,
      kind: 'delete',
      outstanding,
      overdueCount: overdue?.invoiceCount ?? 0,
      plans,
      today: reference,
    })
  },
})

/** Deletes a customer nobody invoiced. What came to hold them meanwhile is said by the question. */
export const deleteCustomer = createAction(routes.customers.delete, {
  middleware: [requireMember()],
  async handler(context) {
    let { id } = context.params
    let repository = context.get(Repository)
    let record = await readCustomerRecord(repository, id)
    if (record === null) return customerNotFound()

    let { customer, invoices, plans } = record
    if (!isDeletable(invoices.length, plans.length)) {
      return redirect(routes.customers.askDelete.href({ id }), 303)
    }

    try {
      await repository.deleteCustomer(id)
    } catch (error) {
      if (!isRepositoryError(error)) throw error
      return redirect(routes.customers.askDelete.href({ id }), 303)
    }
    flashToast(context, { message: tied`Odběratel „${customer.name}“ smazán`, tone: 'neutral' })
    return redirect(routes.customers.index.href(), 303)
  },
})
