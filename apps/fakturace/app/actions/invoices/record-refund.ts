import { createAction } from 'remix/router'

import { parseIsoDate, today } from '../../domain/dates.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { actOn, askAboutInvoice, refuseAct } from './invoice-question.tsx'
import { backFrom } from './invoice-redirects.ts'
import { pressed } from './press-key.ts'

export const askRefund = createAction(routes.invoices.askRefund, {
  middleware: [requireMember()],
  handler(context) {
    return askAboutInvoice(context, 'refund')
  },
})

/**
 * Records that the money went back, which is what takes the corrective document's addendum
 * off the invoice it corrects.
 *
 * `writeOff`'s shape, and the same division of labour: the date is parsed here so a
 * refusal about it reaches the field, and every rule about the document itself is
 * `applyRefund`'s.
 */
export const recordRefund = createAction(routes.invoices.refund, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let submitted = String(context.formData.get('refundedOn') ?? '')
    let on = submitted === '' ? today() : parseIsoDate(submitted)
    if (on === null) {
      return refuseAct(
        context,
        invoice,
        'refund',
        'refundedOn',
        'Vyplňte datum vrácení peněz ve tvaru dd.mm.rrrr.',
      )
    }

    return actOn(context, invoice, 'refund', async (document) => {
      await repository.recordRefund(
        document.id,
        { actKey: pressed(context.formData), on },
        authorOf(context.auth.identity),
      )
      return backFrom(context.formData.get('from'), document, context.request.url)
    })
  },
})
