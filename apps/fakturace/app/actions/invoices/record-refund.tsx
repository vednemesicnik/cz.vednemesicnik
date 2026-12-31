import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { pressed } from './press-key.ts'
import { readActDate } from './questions/act-date.ts'
import {
  answerQuestion,
  askAct,
  type DrawQuestion,
  refuseField,
} from './questions/question-steps.ts'
import { RefundDialog } from './questions/refund-dialog.tsx'

function drawRefund(invoice: Invoice): DrawQuestion {
  return (from, refusal) => (
    <RefundDialog from={from} invoice={invoice} refusal={refusal} today={today()} />
  )
}

export const askRefund = createAction(routes.invoices.askRefund, {
  middleware: [requireMember()],
  handler(context) {
    return askAct(context, routes.invoices.askRefund.href(context.params), drawRefund)
  },
})

/** Records that the money of a corrective document went back. */
export const recordRefund = createAction(routes.invoices.refund, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let draw = drawRefund(invoice)
    let date = readActDate(context.formData, { label: 'Datum vrácení peněz', name: 'refundedOn' })
    if ('field' in date) return refuseField(context, invoice, draw, date)

    let { id } = invoice
    let refund = { actKey: pressed(context.formData), on: date.on }
    return answerQuestion(context, invoice, {
      draw,
      perform: () => repository.recordRefund(id, refund, authorOf(context.auth.identity)),
    })
  },
})
