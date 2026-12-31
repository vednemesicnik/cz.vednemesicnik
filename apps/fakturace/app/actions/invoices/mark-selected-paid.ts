import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { amountOutstanding, isOutstanding } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoicesMarkedPaid, invoicesSkipped } from '../../ui/public/plurals.ts'

/**
 * Marks every selected invoice paid, as of today.
 *
 * Only actions valid for any selection are offered, so there is no intersection
 * to compute and nothing irreversible to guard. Invoices the action cannot apply
 * to are skipped rather than failing the batch — a mixed selection is a normal
 * thing to have, not a mistake to punish.
 */
export const markSelectedPaid = createAction(routes.invoices.bulk, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let ids = context.formData.getAll('selected').map(String)
    let reference = today()

    let recorded = 0

    for (let id of ids) {
      let invoice = await repository.getInvoice(id)
      if (invoice === null || !isOutstanding(invoice)) continue

      // The bulk action means "the rest of it arrived today" — the dialog is where
      // a different amount or date gets said.
      await repository.recordPayment(
        id,
        {
          /* No question stood behind this one: the selection is the whole of what was
             confirmed, and there is no single press for a repeat to be of. */
          actKey: null,
          amount: amountOutstanding(invoice),
          method: 'bank',
          on: reference,
        },
        authorOf(context.auth.identity),
      )
      recorded += 1
    }

    /*
     * The tags on the list do change, so the *outcome* is visible — but not the
     * count, and a selection can contain rows this skips. "Two of the six you picked
     * were already settled" is the thing no row says.
     */
    flashToast(context, {
      message:
        recorded === ids.length
          ? invoicesMarkedPaid(recorded)
          : `${invoicesMarkedPaid(recorded)}, ${invoicesSkipped(ids.length - recorded)}`,
      tone: 'neutral',
    })

    return redirect(routes.invoices.index.href(), 303)
  },
})
