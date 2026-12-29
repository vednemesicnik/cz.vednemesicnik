import { invoiceLabel } from '../../data/invoice-transitions.ts'
import { repositoryError } from '../../data/invoice-repository.ts'
import { currentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { InvoiceMessage as ComposedMessage } from '../../domain/invoice-email.ts'
import { documentFileName } from '../../domain/document-name.ts'
import type { Settings } from '../../domain/invoice.ts'
import type { Copy } from '../../domain/invoice-recipients.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { matchesFiledDocument } from './document-filing.ts'
import { renderInvoiceEmailBody } from './invoice-email-body.server.tsx'

/**
 * Putting the invoice in front of the customer.
 *
 * `7c` makes this the screen's primary action — *"Odeslat e-mailem"* — and `7a` records
 * the result as *"U dokladu je datum, adresa a text, kterým odešla"*. So the app sends,
 * and recording a send is what happens **after** one succeeded rather than instead of it.
 * Delivery outside the app is still a real path (`7c`'s *"Označit jako odeslanou mimo
 * aplikaci"*), and it does not come through here.
 *
 * ## The attachment goes via the app, not straight from Drive
 *
 * The mail deployment holds no Drive scope on purpose, so it cannot fetch the document
 * itself: every `/exec` is publicly reachable and a leaked secret there must not also buy
 * read access to every invoice ever filed. The bytes therefore make one extra hop —
 * Drive → here → mail — which is what keeps the two blast radii separate.
 *
 * ## Why this refuses rather than sends something incomplete
 *
 * An invoice e-mail with no invoice attached is worse than no e-mail: the customer has
 * been told to pay and given nothing to pay from, and the history will say it was sent.
 * So a missing document or an unreadable one stops the send, and the person is told which
 * of the two it was.
 */

export type DeliveryRequest = {
  /** The text, already composed and possibly edited on the screen. */
  composed: ComposedMessage
  /**
   * Everyone else who gets it, after the person took any off with the ×.
   *
   * `8b` keeps these apart from the addressee on purpose: their failure is reported but
   * does not put `Nedoručeno` on the document, because a copy's full mailbox says
   * nothing about whether the customer received the invoice.
   */
  copies: readonly Copy[]
  invoice: Invoice
  /** A reminder rather than the invoice itself. Changes the key, not the mechanics. */
  isReminder: boolean
  mail: MailSend
  /** Where this app is reached, for the logo in the message. */
  origin: string
  pdf: InvoicePdf
  /**
   * Where a reply lands.
   *
   * The message says *"stačí odpovědět na tento e-mail"*, and the `From` is whichever
   * account the mail deployment runs under — a mailbox nobody reads on purpose. Without
   * this the invitation is a lie, which is worse than not extending it.
   */
  settings: Settings
}

/**
 * The same value for every attempt at one send, a different one for the next send.
 *
 * The service needs this because a lost answer must not mail the customer twice. It
 * cannot be a hash of the message: sending an invoice, and sending it again after a
 * bounced address is repaired, are two different sends with byte-identical content and
 * **both must arrive**. Only this app knows which is which.
 *
 * So it counts what has already been recorded. Two submits of the same form see the same
 * history and produce the same key, which is what makes a double-click harmless; a
 * deliberate re-send happens after the first was written down, sees one more `sent` event
 * and gets a new key. That is `7a`'s rule — *"Odeslat znovu je samostatná akce"* —
 * expressed as arithmetic.
 *
 * The document version is in there because a corrected invoice is a different document:
 * `5c` sends version 2 to somebody who already holds version 1, and that must never be
 * mistaken for a repeat of the first send.
 */
export function deliveryKey(invoice: Invoice, isReminder: boolean, versionNumber: number): string {
  if (isReminder) return `invoice:${invoice.id}:reminder:${invoice.reminders}`

  let sends = invoice.history.filter((event) => event.kind === 'sent').length
  return `invoice:${invoice.id}:v${versionNumber}:send:${sends}`
}

/** Answers which document version went out, so the caller can record it. */
export async function deliverInvoice(request: DeliveryRequest): Promise<number> {
  let { composed, copies, invoice, isReminder, mail, origin, pdf, settings } = request

  let to = composed.to
  if (to.trim() === '') {
    throw repositoryError(
      'Odběratel nemá e‑mailovou adresu. Doplňte ji na jeho kartě, nebo fakturu doručte jinak a zaznamenejte to.',
    )
  }

  let documentVersion = currentVersion(invoice.versions)
  if (documentVersion === null) {
    // Only reachable when the render failed at issuing: `7a` files the PDF as part of
    // issuing, so an invoice without one is an invoice something went wrong with.
    throw repositoryError(
      `${invoiceLabel(invoice)} nemá uložené PDF, takže není co přiložit. Vystavte dokument znovu.`,
    )
  }

  let fetched = await pdf.fetchPdf(documentVersion.fileId)
  if (!fetched.ok) {
    throw repositoryError(`Přílohu se nepodařilo načíst z Disku. ${fetched.message}`)
  }

  /*
   * The second look at the document, and the only one taken at the bytes that actually
   * leave. Filing checks what was written; this checks that what is about to be attached
   * is still it — a file replaced or truncated on Drive between issuing and sending is
   * otherwise something the customer discovers, not us.
   *
   * Refusing rather than warning: the alternative is attaching a document we have just
   * established is not ours, and a send cannot be taken back. The invoice keeps its state
   * and the person can issue the document again, which is the one repair that ends with a
   * file the hash agrees with.
   */
  if (!matchesFiledDocument(documentVersion.sha256, fetched.bytes)) {
    /* `8b`'s wording, which says the outcome first and the reason second. Not
       `invoiceLabel`: that reads *Faktura č. 20260009* and would land in the genitive slot
       of this sentence as "PDF Faktura č.", which is not a sentence. */
    let what = invoice.number === null ? 'konceptu' : `faktury ${invoice.number}`

    throw repositoryError(
      `Zpráva neodešla — uložené PDF ${what} není to, které bylo vystaveno. Soubor u faktury někdo přepsal nebo vyměnil. Vystavte dokument znovu a zprávu pošlete znovu — přiloží se ověřená kopie.`,
      { repair: 'refile-document' },
    )
  }

  /*
   * `8a`: the figures, the signature and the footer are the template's to add, not the
   * sender's to type. So what the person wrote is wrapped rather than sent as it stands.
   */
  let htmlBody = await renderInvoiceEmailBody({
    invoice,
    // Hosted by this app on its own domain, as `8a` asks. A mail client that blocks it
    // loses a mark and nothing else.
    logoUrl: `${origin}/vdm-square-logo.png`,
    message: composed.body,
    title: composed.title,
  })

  let replyTo = settings.supplier.email.trim()
  let senderName = settings.supplier.name.trim()

  let sent = await mail.send({
    // The document's name, and the file's — one rule, in `documentFileName`.
    attachment: { bytes: fetched.bytes, name: documentFileName(invoice) },
    htmlBody,
    ...(senderName === '' ? {} : { name: senderName }),
    ...(replyTo === '' ? {} : { replyTo }),
    idempotencyKey: deliveryKey(invoice, isReminder, documentVersion.versionNumber),
    subject: composed.subject,
    to,
    // One string for the service, whatever the addresses came from — `8b` treats the
    // copy list as one answer rather than as two halves with different origins.
    ...(copies.length === 0 ? {} : { cc: copies.map((copy) => copy.address).join(', ') }),
  })

  if (!sent.ok) throw repositoryError(sent.message)

  return documentVersion.versionNumber
}
