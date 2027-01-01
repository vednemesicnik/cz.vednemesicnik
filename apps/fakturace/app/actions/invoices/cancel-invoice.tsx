import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { createAction } from 'remix/router'

import { CANCEL_REASON_MISSING, checkReason } from '../../domain/act-reason.ts'
import { hasConfirmedPayment, type Invoice } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { CancelDialog } from './questions/cancel-dialog.tsx'
import {
  answerQuestion,
  askAct,
  type DrawQuestion,
  refuseField,
  renderQuestion,
} from './questions/question-steps.ts'
import { reasonRefusal } from './questions/reason-refusal.ts'

function drawCancel(invoice: Invoice): DrawQuestion {
  return (from, refusal) => <CancelDialog from={from} invoice={invoice} refusal={refusal} />
}

export const askCancel = createAction(routes.invoices.askCancel, {
  middleware: [requireMember()],
  handler(context) {
    return askAct(context, routes.invoices.askCancel.href(context.params), drawCancel)
  },
})

export const cancelInvoice = createAction(routes.invoices.cancel, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()
    let draw = drawCancel(invoice)

    /* Money came in since the question was asked: the dialog says what has to come first (`9h`). */
    if (hasConfirmedPayment(invoice)) return renderQuestion(context, invoice, draw, { status: 422 })

    let checked = checkReason(String(context.formData.get('reason') ?? ''))
    if (!checked.ok) {
      let sentences = {
        missing: CANCEL_REASON_MISSING,
        tooLong: tied`Zkraťte důvod storna na nejvýše 1\u00a0000 znaků.`,
      }
      return refuseField(context, invoice, draw, reasonRefusal(checked.problem, sentences))
    }

    let { id } = invoice
    let { reason } = checked
    return answerQuestion(context, invoice, {
      draw,
      fields: ['reason'],
      perform: () => repository.cancelInvoice(id, reason, authorOf(context.auth.identity)),
    })
  },
})
