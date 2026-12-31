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

export const askReturnForCorrection = createAction(routes.invoices.askReturnForCorrection, {
  middleware: [requireMember()],
  handler(context) {
    return askAboutInvoice(context, 'return')
  },
})

/** Unlocks a sent invoice for editing, on the customer's say-so. */
export const returnForCorrection = createAction(routes.invoices.returnForCorrection, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let reason = String(context.formData.get('reason') ?? '').trim()
    let submitted = String(context.formData.get('returnedOn') ?? '')
    let on = submitted === '' ? today() : parseIsoDate(submitted)
    if (on === null) {
      return refuseAct(
        context,
        invoice,
        'return',
        'returnedOn',
        'Vyplňte datum vrácení ve tvaru dd.mm.rrrr.',
      )
    }

    return actOn(context, invoice, 'return', async (returned) => {
      await repository.returnForCorrection(
        returned.id,
        { actKey: pressed(context.formData), on, reason },
        authorOf(context.auth.identity),
      )
      return backFrom(context.formData.get('from'), returned, context.request.url)
    })
  },
})
