import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { createAction } from 'remix/router'

import { invoiceLabel } from '../../data/invoice-transitions.ts'
import { today } from '../../domain/dates.ts'
import { documentEnding } from '../../domain/document-name.ts'
import { type Invoice, isSettled, wasPressed } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { readPaymentAnswer } from './payment-answer.ts'
import { pressed } from './press-key.ts'
import { owedBeside, PaymentDialog } from './questions/payment-dialog.tsx'
import {
  answerQuestion,
  askAct,
  type DrawQuestion,
  leadBack,
  refuseField,
} from './questions/question-steps.ts'

function drawPayment(invoice: Invoice): DrawQuestion {
  return (from, refusal) => (
    <PaymentDialog from={from} invoice={invoice} refusal={refusal} today={today()} />
  )
}

export const askMarkPaid = createAction(routes.invoices.askMarkPaid, {
  middleware: [requireMember()],
  handler(context) {
    return askAct(context, routes.invoices.askMarkPaid.href(context.params), drawPayment)
  },
})

export const recordPayment = createAction(routes.invoices.markPaid, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    /* A press sent twice is answered before its fields are read: _Celý zbytek_ is what is owed, and
       the first one left nothing. */
    let actKey = pressed(context.formData)
    if (wasPressed(invoice, actKey)) return leadBack(context, invoice)

    /* Settled since the question was asked, most likely by the same transfer. The store takes an
       overpayment, so it is refused here. */
    if (isSettled(invoice)) {
      let ending = documentEnding(invoice)
      flashToast(context, {
        message: tied`${invoiceLabel(invoice)} už je cel${ending} zaplacen${ending}. Zadaná platba se nezapsala.`,
        tone: 'error',
      })
      return leadBack(context, invoice)
    }

    let draw = drawPayment(invoice)
    let answer = readPaymentAnswer(context.formData, owedBeside(invoice))
    if ('field' in answer) return refuseField(context, invoice, draw, answer)

    let { id } = invoice
    let payment = { actKey, ...answer }
    return answerQuestion(context, invoice, {
      draw,
      fields: ['amount'],
      perform: () => repository.recordPayment(id, payment, authorOf(context.auth.identity)),
    })
  },
})

/** Takes every payment back, from the menu or from the dialog of a cancellation it stands before. */
export const removePayments = createAction(routes.invoices.markUnpaid, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    /* With none left it is a press sent twice, which is answered as done. */
    if (invoice.payments.length > 0) {
      await repository.removePayments(invoice.id, authorOf(context.auth.identity))
    }
    return leadBack(context, invoice)
  },
})
