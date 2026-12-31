import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { authorOf } from '../../domain/person.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import { fileInvoiceDocument } from './document-filing.ts'
import { renderInvoiceDocumentHtml } from './invoice-document.server.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { flashSendDraft, sendDraftFrom } from './send-draft.server.ts'

/**
 * Makes the filed document again, as a **new** version, when the stored one stopped
 * matching what was issued.
 *
 * Reached only from the banner a refused send leaves behind (`8b`). Nothing about the
 * doklad changes — the frozen data are the data — so this is `issue`'s filing step
 * without the ledger half: no number is spent, no state moves, and the previous
 * version stays where it is with the hash that does not match. That row is the only
 * record that the file was tampered with, so keeping it is the point rather than an
 * omission.
 */
export const refileDocument = createAction(routes.invoices.refileDocument, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let by = authorOf(context.auth.identity)
    let filed = await fileInvoiceDocument({
      by,
      invoice,
      pdf: context.get(Documents),
      renderHtml: (printed) => renderInvoiceDocumentHtml(printed, context.get(Signatures)),
    })

    await repository.refileDocument(invoice.id, filed, by)

    /* Back to the send screen rather than the doklad: the person was in the middle of
       sending, and the message they wrote goes back into the form. */
    let isReminder = context.formData.get('kind') === 'reminder'
    flashSendDraft(context, {
      ...sendDraftFrom(context.formData),
      invoiceId: invoice.id,
      isReminder,
    })

    return redirect(
      `${routes.invoices.compose.href({ id: invoice.id })}?kind=${isReminder ? 'reminder' : 'invoice'}`,
      303,
    )
  },
})
