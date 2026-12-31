import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { type Invoice, resolvedReason, WRITE_OFF_REASONS } from '../../domain/invoice.ts'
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
  leadBack,
  refuseField,
} from './questions/question-steps.ts'
import { WriteOffDialog } from './questions/write-off-dialog.tsx'

function drawWriteOff(invoice: Invoice): DrawQuestion {
  return (from, refusal) => (
    <WriteOffDialog from={from} invoice={invoice} refusal={refusal} today={today()} />
  )
}

export const askWriteOff = createAction(routes.invoices.askWriteOff, {
  middleware: [requireMember()],
  handler(context) {
    return askAct(context, routes.invoices.askWriteOff.href(context.params), drawWriteOff)
  },
})

/** Gives up on collecting, leaving the document exactly as it stands. */
export const writeOffInvoice = createAction(routes.invoices.writeOff, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let draw = drawWriteOff(invoice)
    let reason = resolvedReason(
      WRITE_OFF_REASONS,
      String(context.formData.get('reason') ?? ''),
      String(context.formData.get('customReason') ?? ''),
    )
    if (reason === null) {
      return refuseField(context, invoice, draw, {
        field: 'customReason',
        message: tied`Napište vlastní důvod odpisu.`,
      })
    }
    let date = readActDate(context.formData, { label: 'Datum odpisu', name: 'writtenOffOn' })
    if ('field' in date) return refuseField(context, invoice, draw, date)

    let { id } = invoice
    let writeOff = { actKey: pressed(context.formData), on: date.on, reason }
    return answerQuestion(context, invoice, {
      draw,
      fields: ['reason'],
      perform: () => repository.writeOff(id, writeOff, authorOf(context.auth.identity)),
    })
  },
})

export const reverseWriteOff = createAction(routes.invoices.restore, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    /* With none it is a press sent twice, which is answered as done. */
    if (invoice.writeOff !== null) {
      await repository.reverseWriteOff(invoice.id, authorOf(context.auth.identity))
    }
    return leadBack(context, invoice)
  },
})
