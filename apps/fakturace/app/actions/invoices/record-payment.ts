import { createAction } from 'remix/router'

import { amountOutstanding, wasPressed } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { actOn, askAboutInvoice, refuseAct } from './invoice-question.tsx'
import { backFrom } from './invoice-redirects.ts'
import { readPaymentAnswer } from './payment-answer.ts'
import { pressed } from './press-key.ts'

export const askMarkPaid = createAction(routes.invoices.askMarkPaid, {
  middleware: [requireMember()],
  handler(context) {
    return askAboutInvoice(context, 'mark-paid')
  },
})

export const recordPayment = createAction(routes.invoices.markPaid, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    /*
     * A press already answered is answered again the same way, without the form being read a
     * second time — and this act is the one that needs it said here rather than left to the
     * store. *Celá částka* means whatever is still outstanding, so once the lost press has
     * settled the invoice the amount below is nothing and the refusal *„Zadejte částku
     * platby"* stands under a payment that is sitting on the document. The other two acts
     * read nothing that their own first press moved, so their repeat reaches the store.
     */
    if (wasPressed(invoice, pressed(context.formData))) {
      return backFrom(context.formData.get('from'), invoice, context.request.url)
    }

    let answer = readPaymentAnswer(context.formData, amountOutstanding(invoice))
    if ('field' in answer) {
      return refuseAct(context, invoice, 'mark-paid', answer.field, answer.message)
    }

    return actOn(context, invoice, 'mark-paid', async (paid) => {
      await repository.recordPayment(
        paid.id,
        { actKey: pressed(context.formData), ...answer },
        authorOf(context.auth.identity),
      )
      return backFrom(context.formData.get('from'), paid, context.request.url)
    })
  },
})

/**
 * From the menu, or as the answer of the question that refuses a storno on a settled invoice,
 * which is why it lands where the act was chosen.
 *
 * An invoice with nothing left to take back is answered as done rather than refused: that is
 * a second press whose first answer was lost.
 */
export const removePayments = createAction(routes.invoices.markUnpaid, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    if (invoice.payments.length > 0) {
      await repository.removePayments(invoice.id, authorOf(context.auth.identity))
    }
    return backFrom(context.formData.get('from'), invoice, context.request.url)
  },
})
