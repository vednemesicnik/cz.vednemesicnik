import { redirect } from 'remix/response/redirect'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import type { SignatureStore } from '../../data/signatures.server.ts'
import type { Customer } from '../../domain/customer.ts'
import { toCustomerDraft } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { Actor } from '../../domain/person.ts'
import { authorOf } from '../../domain/person.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import { routes } from '../../routes.ts'
import type { IssueLanding } from '../../ui/invoice-actions.ts'
import { offersRemember, printHref } from '../../ui/invoice-actions.ts'
import { fileInvoiceDocument } from './document-filing.ts'
import { renderInvoiceDocumentHtml } from './invoice-document.server.tsx'
import { toDetail } from './invoice-redirects.ts'

/**
 * The accounting act, and then the landing — one function because `5d` says so.
 *
 * *„Účetní půlka je u všech čtyř aktů táž"*, and three callers now perform it: the doklad's own
 * `Vystavit a …`, and the form's when it saves and issues in one POST. A second copy of the
 * ordering below is how the four acts would come to file their documents differently.
 *
 * `7a`: *"Vystavení je účetní úkon — přiřadí číslo, zamkne částky, založí PDF."* The filing runs
 * after the number exists, because the document is named after it and carries it as the variable
 * symbol. That ordering has a consequence worth being plain about: a converter that is down
 * leaves an invoice which is genuinely issued and has no document yet, and the error says so
 * rather than pretending the whole act failed. The number is spent either way — it is a ledger
 * entry, not a reservation — and re-rendering is what fixes the missing file.
 */
export async function performIssue(options: {
  customer: Customer | null
  identity: Actor
  invoice: Invoice
  landing: IssueLanding
  pdf: InvoicePdf
  remembers: boolean
  repository: InvoiceRepository
  signatures: SignatureStore
}): Promise<Response> {
  let { customer, identity, invoice, landing, pdf, remembers, repository, signatures } = options
  let by = authorOf(identity)

  let issued = await repository.issueInvoice(invoice.id, identity)

  /*
   * *„Zapisuje se až vystavením, spolu s fakturou"* — so it runs here and not when the box was
   * ticked, and never when the act was refused above. `offersRemember` is the same predicate the
   * panel drew the row under, asked a second time because a form can carry a field the screen
   * had no reason to draw.
   */
  if (remembers && customer !== null && offersRemember(issued.delivery, customer.delivery)) {
    await repository.updateCustomer(
      customer.id,
      { ...toCustomerDraft(customer), delivery: 'email' },
      by,
    )
  }

  let filed = await fileInvoiceDocument({
    by,
    invoice: issued,
    pdf,
    renderHtml: (printed) => renderInvoiceDocumentHtml(printed, signatures),
  })

  let recorded = await repository.recordDocumentVersion(issued.id, filed, by)

  /* The print landing is the one moment the app knows paper was asked for, and the only thing
     `5d`'s *Vytištěno* band may stand on — the dialog it opens is the browser's, and so is
     *Tisknout* on the preview. */
  if (landing === 'print') recorded = await repository.recordPrinted(issued.id, today())

  return toLanding(landing, recorded)
}

/**
 * Where the issuing act puts the person, which is the only thing `5d`'s four differ in.
 *
 * *„Tlačítko vystaví a přistane tam, kde se akt dokončuje."* Not one of them performs the
 * delivery here: the e-mail is written on `8b`, where the text *„se přepisuje pro tuhle jednu
 * fakturu"*, and the print is a dialog the app can open and cannot watch — *„Tisk aplikace
 * nevidí."* A button whose one half sent and whose other half merely offered would teach that
 * the name of an act does not say what it does.
 *
 * `compose` and not `send`: the second is the POST that records what left, and a 303 onto it
 * would answer 405. And `pdf` does not redirect to the file, though that is the obvious move —
 * `document` answers with `attachmentDisposition`, so a browser downloads it without
 * navigating, which would leave the person on the form they pressed the button from rather
 * than on the doklad `5d` says they end up on. The detail starts the download instead.
 *
 * The query keys are their own, and the landing is the only thing they say: what an act asks
 * before it happens is a path of its own (`10a`), so nothing about a question is ever read off
 * this screen's address.
 */
function toLanding(landing: IssueLanding, invoice: Invoice): Response {
  let id = invoice.id

  if (landing === 'send') return redirect(routes.invoices.compose.href({ id }), 303)
  if (landing === 'print') return redirect(printHref(id), 303)
  if (landing === 'pdf') return redirect(`${routes.invoices.detail.href({ id })}?download=1`, 303)

  return toDetail(invoice)
}
