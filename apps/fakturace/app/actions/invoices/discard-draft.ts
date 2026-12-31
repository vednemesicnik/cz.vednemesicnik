import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { createAction } from 'remix/router'

import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { actOn, askAboutInvoice } from './invoice-question.tsx'
import { backFrom } from './invoice-redirects.ts'

export const askDiscard = createAction(routes.invoices.askDiscard, {
  middleware: [requireMember()],
  handler(context) {
    return askAboutInvoice(context, 'discard')
  },
})

export const discardDraft = createAction(routes.invoices.discard, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    return actOn(context, invoice, 'discard', async (draft) => {
      await repository.deleteDraft(draft.id)

      /*
       * The list comes back with the row simply gone, and an absence is not evidence —
       * this is exactly the case the toast exists for. No action on it: there is nothing
       * left to show, and `9g` makes the action optional for that reason.
       *
       * No number in the sentence, unlike the design's example: a draft has none. What
       * identifies it to the person who just deleted it is who it was for.
       */
      flashToast(context, {
        message: `Koncept pro ${draft.customer.name} smazán`,
        tone: 'neutral',
      })

      /* The one act whose fallback is not the doklad: it has just been deleted, so its
         address would answer 404. The list is where a draft's absence reads, filter and
         all (`10a`, *Rozhoduje adresa odpovědi*).
         The screen the act was chosen on is honoured for the same reason as everywhere
         else, **unless it is this doklad**: the form names where the question was asked, and
         that place is what has just gone. */
      let chosenOn = context.formData.get('from')
      let deleted = routes.invoices.detail.href({ id: draft.id })

      return backFrom(
        typeof chosenOn === 'string' && chosenOn.startsWith(deleted) ? null : chosenOn,
        draft,
        context.request.url,
        routes.invoices.index.href(),
      )
    })
  },
})
