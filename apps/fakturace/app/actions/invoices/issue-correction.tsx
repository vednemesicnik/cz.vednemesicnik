import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { createAction } from 'remix/router'

import { isRepositoryError } from '../../data/invoice-repository.ts'
import { parseIsoDate, today } from '../../domain/dates.ts'
import { currentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { CORRECTION_REASONS, resolvedReason } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { parseAmount } from '../../domain/public/money.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import type { CreditNoteRefusal } from './credit-note-page.tsx'
import { CreditNotePage, creditNoteAddresses } from './credit-note-page.tsx'
import { fileInvoiceDocument } from './document-filing.ts'
import { renderInvoiceDocumentHtml } from './invoice-document.server.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import type { QuestionContext } from './invoice-question.tsx'
import { toDetail } from './invoice-redirects.ts'
import { pressed } from './press-key.ts'

/**
 * The corrective document's form — the screen `7i` draws, on the way in and after a refusal.
 *
 * One helper for both because the two differ by a single argument: a fresh `actKey` is minted
 * per drawing, so the second press of a form that was answered once carries the key the store
 * already knows while a form drawn again is a new press.
 *
 * It is not `drawQuestion`'s neighbour by accident — it does the same job for a form too long
 * for a question — but it shares none of its code.
 */
async function drawCreditNote(
  context: QuestionContext,
  invoice: Invoice,
  refusal?: CreditNoteRefusal,
  init?: ResponseInit,
): Promise<Response> {
  let settings = await context.get(Repository).getSettings()

  return context.render(
    <CreditNotePage
      actKey={newKey()}
      dueDate={today().add({ days: settings.invoice.dueDays })}
      editor={context.auth.identity}
      invoice={invoice}
      refusal={refusal}
      today={today()}
    />,
    init,
  )
}

/**
 * A rule refused the act, and the form comes back with what was typed still in it.
 *
 * The shape is `9g`'s test asked of this screen — *„spravilo by to pole, které plocha má?"* — and
 * the screen answers it with its own list of controls rather than a question's: a sentence under
 * the control it names, or the page's banner with the primary gone.
 */
function refuseCreditNote(
  context: QuestionContext & { formData: FormData },
  invoice: Invoice,
  field: string | null,
  message: string,
): Promise<Response> {
  let refusal: CreditNoteRefusal = {
    field: creditNoteAddresses(field) ? field : null,
    message,
    submitted: context.formData,
  }

  return drawCreditNote(context, invoice, refusal, { status: 422 })
}

/** The form `7i` draws, on the invoice the corrective document will be issued against. */
export const showCorrectionForm = createAction(routes.invoices.creditNote, {
  middleware: [requireMember()],
  async handler(context) {
    let invoice = await context.get(Repository).getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    return drawCreditNote(context, invoice)
  },
})

/**
 * Writes a corrective tax document and goes to it, not back to the invoice.
 *
 * The new document is the thing that was just created and the thing that has to
 * be checked and sent on, so landing on the original would hide the result of
 * the action behind a link.
 */
export const issueCorrection = createAction(routes.invoices.createCreditNote, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let reason = resolvedReason(
      CORRECTION_REASONS,
      String(context.formData.get('reason') ?? ''),
      String(context.formData.get('customReason') ?? ''),
    )
    if (reason === null) {
      return refuseCreditNote(
        context,
        invoice,
        'customReason',
        'Napište vlastní důvod — z volby Jiný důvod se popis položky nesloží.',
      )
    }
    let amount = parseAmount(String(context.formData.get('amount') ?? ''))

    let submitted = String(context.formData.get('issueDate') ?? '')
    let issueDate = submitted === '' ? today() : parseIsoDate(submitted)
    if (issueDate === null) {
      return refuseCreditNote(
        context,
        invoice,
        'issueDate',
        'Vyplňte datum vystavení ve tvaru dd.mm.rrrr.',
      )
    }

    /*
     * The readable half of `assertCorrectable`'s rule about the amount, said here so the
     * refusal reaches the screen as one a field can fix. `required` only keeps the box from
     * being empty; text that does not parse arrives as `0`, and a rule left to the
     * repository comes back as a dead form with the reason and the date gone.
     */
    if (!(amount > 0)) {
      return refuseCreditNote(context, invoice, 'amount', 'Částka opravy musí být kladná.')
    }

    let isIncrease = context.formData.get('direction') === 'increase'
    /* Read only for an increase: under *Snížit* the field is hidden but still submitted, and a
       decrease has no term to take from it. */
    let dueDate = null
    if (isIncrease) {
      dueDate = parseIsoDate(String(context.formData.get('dueDate') ?? ''))
      if (dueDate === null) {
        return refuseCreditNote(
          context,
          invoice,
          'dueDate',
          'Vyplňte datum splatnosti ve tvaru dd.mm.rrrr.',
        )
      }
    }

    let by = authorOf(context.auth.identity)
    let correction: Invoice

    try {
      correction = await repository.issueCorrection(
        invoice.id,
        /* The form asks for a size and a direction; the direction is the sign. */
        {
          actKey: pressed(context.formData),
          change: isIncrease ? amount : -amount,
          dueDate,
          issueDate,
          reason,
        },
        context.auth.identity,
      )
    } catch (error) {
      if (!isRepositoryError(error)) throw error

      return refuseCreditNote(context, invoice, error.field, error.message)
    }

    /*
     * The same ordering `performIssue` follows, and outside the `catch` above for the same
     * reason it gives: the number is spent and the document exists, so a converter that is
     * down must not come back as the form redrawn over a doklad that is already there. It
     * goes to `catchProblems`, and `refileDocument` is the repair.
     *
     * Only where nothing is filed yet. A second press of one form answers with the document
     * the first made, and filing again would hang version 2 on a doklad nobody
     * changed — while a press that follows a failed render still gets its PDF.
     */
    if (currentVersion(correction.versions) === null) {
      let filed = await fileInvoiceDocument({
        by,
        invoice: correction,
        pdf: context.get(Documents),
        renderHtml: (printed) => renderInvoiceDocumentHtml(printed, context.get(Signatures)),
      })
      correction = await repository.recordDocumentVersion(correction.id, filed, by)
    }

    /* The document that was just issued, whatever screen the reader came from: it is what this
       one produces (`7j`). */
    return toDetail(correction)
  },
})
