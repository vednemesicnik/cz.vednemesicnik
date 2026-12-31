import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { Invoice } from '../../domain/invoice.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { askedFrom, askedOnHref } from '../../ui/asked-from.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { DiscardDialog } from './questions/discard-dialog.tsx'
import { answerQuestion, askAct, type DrawQuestion } from './questions/question-steps.ts'

function drawDiscard(invoice: Invoice): DrawQuestion {
  return (from) => <DiscardDialog from={from} invoice={invoice} />
}

export const askDiscard = createAction(routes.invoices.askDiscard, {
  middleware: [requireMember()],
  handler(context) {
    return askAct(context, routes.invoices.askDiscard.href(context.params), drawDiscard)
  },
})

export const discardDraft = createAction(routes.invoices.discard, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let { customer, id } = invoice
    let from = askedFrom(context.url)
    let isOnItsPage = from.page !== 'list' && from.page !== 'customer'
    let leftHref = isOnItsPage ? routes.invoices.index.href() : askedOnHref(invoice, from)

    return answerQuestion(context, invoice, {
      draw: drawDiscard(invoice),
      landing() {
        /* The row is gone, so the list alone does not say that the draft was deleted. */
        flashToast(context, {
          message:
            customer.name === ''
              ? 'Koncept smazán'
              : tied`Koncept pro odběratele „${customer.name}“ smazán`,
          tone: 'neutral',
        })
        return redirect(leftHref, 303)
      },
      perform: () => repository.deleteDraft(id),
    })
  },
})
