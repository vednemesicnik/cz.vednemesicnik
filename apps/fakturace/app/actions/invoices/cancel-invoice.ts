import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { isSettled } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { questionFor } from '../../ui/invoice-questions.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { actOn, askAboutInvoice, crumbOf, drawQuestion } from './invoice-question.tsx'
import { backFrom } from './invoice-redirects.ts'

export const askCancel = createAction(routes.invoices.askCancel, {
  middleware: [requireMember()],
  handler(context) {
    return askAboutInvoice(context, 'cancel')
  },
})

export const cancelInvoice = createAction(routes.invoices.cancel, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    /* Money recorded since the plain storno question was drawn. The answer is the one `9h` draws
       for a settled invoice, with its way forward still pressable — the banner a refusal from
       the store gets would take that confirm away along with the storno's. */
    if (isSettled(invoice)) {
      let question = questionFor('cancel', invoice, today())
      if (question === null) return invoiceNotFound()
      let crumb = crumbOf(question)
      let from = context.formData.get('from')
      return drawQuestion(context, invoice, question, { crumb, from }, { status: 422 })
    }

    return actOn(context, invoice, 'cancel', async (cancelled) => {
      await repository.cancelInvoice(cancelled.id, authorOf(context.auth.identity))
      return backFrom(context.formData.get('from'), cancelled, context.request.url)
    })
  },
})
