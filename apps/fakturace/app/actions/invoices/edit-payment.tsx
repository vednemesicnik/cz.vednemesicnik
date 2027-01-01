import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { createAction } from 'remix/router'

import { invoiceLabel, PAYMENT_GONE } from '../../data/invoice-transitions.ts'
import { today } from '../../domain/dates.ts'
import { documentEnding } from '../../domain/document-name.ts'
import { type Invoice, type Payment, wasPressed } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { paymentQuestionHref } from '../../ui/invoice-actions.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { readPaymentAnswer } from './payment-answer.ts'
import { pressed } from './press-key.ts'
import { owedBeside, PaymentDialog } from './questions/payment-dialog.tsx'
import {
  answerQuestion,
  type DrawQuestion,
  leadBack,
  refuseField,
  renderQuestion,
} from './questions/question-steps.ts'

function paymentOf(invoice: Invoice, paymentId: string): Payment | null {
  return invoice.payments.find((payment) => payment.id === paymentId) ?? null
}

function drawEdit(invoice: Invoice, payment: Payment): DrawQuestion {
  return (from, refusal) => (
    <PaymentDialog
      editing={payment}
      from={from}
      invoice={invoice}
      refusal={refusal}
      today={today()}
    />
  )
}

export const askEditPayment = createAction(routes.invoices.askEditPayment, {
  middleware: [requireMember()],
  async handler(context) {
    let invoice = await context.get(Repository).getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()
    let payment = paymentOf(invoice, context.params.paymentId)
    /* Taken back since: the browser's Back still leads to its question. */
    if (payment === null) return leadBack(context, invoice)

    return paymentQuestionHref(invoice, payment, today()) === null
      ? leadBack(context, invoice)
      : renderQuestion(context, invoice, drawEdit(invoice, payment))
  },
})

export const editPayment = createAction(routes.invoices.editPayment, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()
    let payment = paymentOf(invoice, context.params.paymentId)
    if (payment === null) {
      flashToast(context, { message: PAYMENT_GONE, tone: 'error' })
      return leadBack(context, invoice)
    }

    /* As in `recordPayment`, before the fields are read. */
    let actKey = pressed(context.formData)
    if (wasPressed(invoice, actKey)) return leadBack(context, invoice)

    /* Written off since: the money of such an invoice is not touched before _Vrátit odpis_. */
    if (invoice.writeOff !== null) {
      flashToast(context, {
        message: tied`${invoiceLabel(invoice)} je odepsan${documentEnding(invoice)}. Změny platby se neuložily. Před úpravou platby zvolte „Vrátit odpis“.`,
        tone: 'error',
      })
      return leadBack(context, invoice)
    }

    let draw = drawEdit(invoice, payment)
    let answer = readPaymentAnswer(context.formData, owedBeside(invoice, payment))
    if ('field' in answer) return refuseField(context, invoice, draw, answer)

    let { id } = invoice
    let paymentId = payment.id
    let corrected = { actKey, ...answer }
    return answerQuestion(context, invoice, {
      draw,
      fields: ['amount'],
      perform: () =>
        repository.updatePayment(id, paymentId, corrected, authorOf(context.auth.identity)),
    })
  },
})

/** Takes one payment back. One that is gone already is a press sent twice, answered as done. */
export const removePayment = createAction(routes.invoices.removePayment, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let { id, paymentId } = context.params
    return answerQuestion(context, invoice, {
      draw: () => null,
      perform: () => repository.removePayment(id, paymentId, authorOf(context.auth.identity)),
    })
  },
})
