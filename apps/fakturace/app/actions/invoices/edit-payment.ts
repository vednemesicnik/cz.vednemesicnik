import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import type { Invoice, Payment } from '../../domain/invoice.ts'
import { outstandingAmount, wasPressed } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { paymentQuestion } from '../../ui/invoice-questions.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { actOn, crumbOf, drawQuestion, refuseAct } from './invoice-question.tsx'
import type { Asking } from './invoice-question.tsx'
import { backFrom } from './invoice-redirects.ts'
import { readPaymentAnswer } from './payment-answer.ts'
import { pressed } from './press-key.ts'

/** The payment an address names, when the invoice still has it. */
function paymentOf(invoice: Invoice, paymentId: string): Payment | null {
  return invoice.payments.find((payment) => payment.id === paymentId) ?? null
}

/**
 * One payment's card — `7g` in its edit mode, at the payment's own address. An address naming
 * a payment the invoice does not have is a page that does not exist.
 */
export const askEditPayment = createAction(routes.invoices.askEditPayment, {
  middleware: [requireMember()],
  async handler(context) {
    let invoice = await context.get(Repository).getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()
    let payment = paymentOf(invoice, context.params.paymentId)
    if (payment === null) return invoiceNotFound()

    let question = paymentQuestion(invoice, payment, today())
    let from = context.url.searchParams.get('from')
    return drawQuestion(context, invoice, question, { crumb: crumbOf(question), from })
  },
})

export const editPayment = createAction(routes.invoices.editPayment, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()
    let payment = paymentOf(invoice, context.params.paymentId)
    if (payment === null) return invoiceNotFound()

    /* Before the form is read, as in `markPaid`: *Celá částka* is counted from the other
       payments, and a repeat of a press that already landed must not be refused over them. */
    if (wasPressed(invoice, pressed(context.formData))) {
      return backFrom(context.formData.get('from'), invoice, context.request.url)
    }

    let editing = payment
    let asking: Asking = (refusal) => paymentQuestion(invoice, editing, today(), refusal)
    let others = invoice.payments.filter((candidate) => candidate.id !== editing.id)
    let answer = readPaymentAnswer(context.formData, outstandingAmount(invoice.total, others))
    if ('field' in answer) {
      return refuseAct(context, invoice, 'edit-payment', answer.field, answer.message, asking)
    }

    return actOn(
      context,
      invoice,
      'edit-payment',
      async (current) => {
        await repository.updatePayment(
          current.id,
          editing.id,
          { actKey: pressed(context.formData), ...answer },
          authorOf(context.auth.identity),
        )
        return backFrom(context.formData.get('from'), current, context.request.url)
      },
      asking,
    )
  },
})

/**
 * The word at the foot of the same card. No 404 for a payment that is gone: a repeated press
 * finds it gone, and the state it asked for holds — see `removePayment` on the repository.
 */
export const removePayment = createAction(routes.invoices.removePayment, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let payment = paymentOf(invoice, context.params.paymentId)
    let asking: Asking = (refusal) =>
      payment === null ? null : paymentQuestion(invoice, payment, today(), refusal)

    return actOn(
      context,
      invoice,
      'edit-payment',
      async (current) => {
        await repository.removePayment(
          current.id,
          context.params.paymentId,
          authorOf(context.auth.identity),
        )
        return backFrom(context.formData.get('from'), current, context.request.url)
      },
      asking,
    )
  },
})
