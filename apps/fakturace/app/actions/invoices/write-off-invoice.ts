import { createAction } from 'remix/router'

import { parseIsoDate, today } from '../../domain/dates.ts'
import { WRITE_OFF_REASONS, resolvedReason } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { actOn, askAboutInvoice, refuseAct } from './invoice-question.tsx'
import { backFrom, toDetail } from './invoice-redirects.ts'
import { pressed } from './press-key.ts'

export const askWriteOff = createAction(routes.invoices.askWriteOff, {
  middleware: [requireMember()],
  handler(context) {
    return askAboutInvoice(context, 'write-off')
  },
})

/** Gives up on collecting, leaving the document exactly as it stands. */
export const writeOffInvoice = createAction(routes.invoices.writeOff, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let reason = resolvedReason(
      WRITE_OFF_REASONS,
      String(context.formData.get('reason') ?? ''),
      String(context.formData.get('customReason') ?? ''),
    )
    if (reason === null) {
      return refuseAct(
        context,
        invoice,
        'write-off',
        'customReason',
        'Napište vlastní důvod — z volby Jiný důvod se věta nesloží.',
      )
    }
    let submitted = String(context.formData.get('writtenOffOn') ?? '')
    let on = submitted === '' ? today() : parseIsoDate(submitted)
    if (on === null) {
      return refuseAct(
        context,
        invoice,
        'write-off',
        'writtenOffOn',
        'Vyplňte datum odpisu ve tvaru dd.mm.rrrr.',
      )
    }

    return actOn(context, invoice, 'write-off', async (written) => {
      await repository.writeOff(
        written.id,
        { actKey: pressed(context.formData), on, reason },
        authorOf(context.auth.identity),
      )
      return backFrom(context.formData.get('from'), written, context.request.url)
    })
  },
})

export const reverseWriteOff = createAction(routes.invoices.restore, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    await repository.reverseWriteOff(invoice.id, authorOf(context.auth.identity))
    return toDetail(invoice)
  },
})
