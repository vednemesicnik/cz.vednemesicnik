import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { RETURN_REASON_MISSING, checkReason } from '../../domain/act-reason.ts'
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
import { reasonRefusal } from './questions/reason-refusal.ts'
import { ReturnDialog } from './questions/return-dialog.tsx'

function drawReturn(invoice: Invoice): DrawQuestion {
  return (from, refusal) => (
    <ReturnDialog from={from} invoice={invoice} refusal={refusal} today={today()} />
  )
}

export const askReturnForCorrection = createAction(routes.invoices.askReturnForCorrection, {
  middleware: [requireMember()],
  handler(context) {
    return askAct(context, routes.invoices.askReturnForCorrection.href(context.params), drawReturn)
  },
})

/** Unlocks a sent invoice for editing, on the customer's say-so. */
export const returnForCorrection = createAction(routes.invoices.returnForCorrection, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let draw = drawReturn(invoice)
    let checked = checkReason(String(context.formData.get('reason') ?? ''))
    if (!checked.ok) {
      let sentences = {
        missing: RETURN_REASON_MISSING,
        tooLong: tied`Zkraťte popis na nejvýše 1\u00a0000 znaků.`,
      }
      return refuseField(context, invoice, draw, reasonRefusal(checked.problem, sentences))
    }
    let date = readActDate(context.formData, { label: 'Datum vrácení', name: 'returnedOn' })
    if ('field' in date) return refuseField(context, invoice, draw, date)

    let { id } = invoice
    let returned = {
      actKey: pressed(context.formData),
      on: date.on,
      reason: checked.reason,
    }
    return answerQuestion(context, invoice, {
      draw,
      fields: ['reason'],
      /* The invoice was unlocked to be mended, and that is done in its form. */
      landing: () => redirect(routes.invoices.edit.href({ id }), 303),
      perform: () => repository.returnForCorrection(id, returned, authorOf(context.auth.identity)),
    })
  },
})
