import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { firingPlans } from '../../ui/recurrence-labels.ts'
import { customerNotFound } from './customer-not-found.ts'
import { readCustomerRecord } from './customer-record.ts'
import { renderDetails } from './render-details.tsx'

/** _Archivovat odběratele?_ over _Údaje_. A customer who is there already has nothing to be asked. */
export const askArchive = createAction(routes.customers.askArchive, {
  middleware: [requireMember()],
  async handler(context) {
    let { id } = context.params
    let record = await readCustomerRecord(context.get(Repository), id)
    if (record === null) return customerNotFound()
    if (record.customer.archived) return redirect(routes.customers.details.href({ id }), 303)

    let runningCount = firingPlans(record.plans, today()).length
    return renderDetails(context, record, { kind: 'archive', runningCount })
  },
})

/** Takes a customer out of the picker of a new invoice and pauses their standing orders. */
export const archiveCustomer = createAction(routes.customers.archive, {
  middleware: [requireMember()],
  async handler(context) {
    let { id } = context.params
    let repository = context.get(Repository)
    if ((await repository.getCustomer(id)) === null) return customerNotFound()

    await repository.setCustomerArchived(id, true, authorOf(context.auth.identity))
    flashToast(context, { message: 'Odběratel archivován', tone: 'neutral' })
    return redirect(routes.customers.details.href({ id }), 303)
  },
})

/** Brings a customer back; the standing orders the archive paused stay paused. */
export const restoreCustomer = createAction(routes.customers.restore, {
  middleware: [requireMember()],
  async handler(context) {
    let { id } = context.params
    let repository = context.get(Repository)
    if ((await repository.getCustomer(id)) === null) return customerNotFound()

    await repository.setCustomerArchived(id, false, authorOf(context.auth.identity))
    flashToast(context, { message: 'Odběratel vrácen z archivu', tone: 'neutral' })
    return redirect(routes.customers.detail.href({ id }), 303)
  },
})
