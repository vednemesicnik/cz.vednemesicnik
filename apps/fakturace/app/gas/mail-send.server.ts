import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * Sending an invoice e-mail.
 *
 * `SCRIPT__Mail__Send`, deployed under the Workspace account that invoices should come from.
 * A web app sends as the account that executes it, so that deployment *is* the From address.
 * The same source ships under several accounts as separate projects; `GAS_MAIL_SEND_URL` picks
 * which one this app talks to. The suite and the fake app send through
 * `fake-services.server.ts`.
 *
 * ## Why this is not the same service as the bounce reader
 *
 * It used to be: one deployment did both, justified as "an invoice that bounced is not
 * sent, so they are one subject". That relationship is real but belongs to **this app's
 * domain model** — it says nothing about where code is deployed. Deployments split by
 * **privilege**: sending needs `https://mail.google.com/`, reading delivery failures needs
 * `gmail.readonly`, and one leaked `/exec` secret should not buy both. See
 * `mail-bounces.server.ts`, and `SCRIPT__Mail__Bounces#4` for the whole argument.
 *
 * ## Why the attachment travels as base64
 *
 * The mail deployment holds **no Drive scope**, on purpose: every `/exec` is publicly
 * reachable, so a leaked secret there must not also grant read access to every invoice
 * ever filed. The app fetches the PDF bytes from `SCRIPT__Drive__Invoice_Pdf` — which does
 * hold that scope — and passes them in. One extra round trip, two separate blast radii,
 * and the two can run under different Google accounts without sharing anything.
 */

export type InvoiceAttachment = {
  /** base64. */
  bytes: string
  /** File name as the recipient sees it, e.g. `Faktura 20260014.pdf`. */
  name: string
}

export type InvoiceMessage = {
  attachment?: InvoiceAttachment
  /** The customer record's second recipient, when it has one. */
  cc?: string
  htmlBody: string
  /**
   * The same value on every attempt at one logical send. **Required by the service**, not
   * merely accepted: a caller without one is a caller whose retry after a timeout mails
   * the customer twice.
   *
   * Deliberately not derived from the message. Sending an invoice, then sending it again
   * after a bounced address is repaired, is two different sends with byte-identical
   * content — both must reach the customer, so a content hash would collapse them. Only
   * the caller knows which is which.
   */
  idempotencyKey: string
  /**
   * How the sender is shown — `8a`'s *"Vedneměsíčník, z. s. <fakturace@…>"*.
   *
   * The address is whichever account the deployment runs under and cannot be changed
   * from here; the name in front of it can, and without it an invoice arrives from a
   * bare mailbox nobody recognises. The service falls back to its own default when this
   * is absent.
   */
  name?: string
  replyTo?: string
  subject: string
  to: string
}

export type SendReceipt = {
  /**
   * True when this answer is a repeat: an earlier call with the same key sent the message
   * and nothing was sent now.
   *
   * There is no `remainingQuota` here, unlike the bespoke sender this replaces. The Mailer
   * answers `{ ok: true }` and nothing else — it is a general service and does not report
   * the caller's daily allowance. Workspace allows 1,500 external recipients a day and
   * this app is nowhere near it; the way to hit it is a retry loop on the wrong error,
   * which the idempotency key is a better answer to than a number on screen would be.
   */
  idempotent?: boolean
}

export type MailSend = {
  send(message: InvoiceMessage): Promise<GasResult<SendReceipt>>
}

export function createAppsScriptMailSend(endpoint: SignedEndpoint | null): MailSend {
  return {
    async send(message) {
      return postSigned<SendReceipt>(endpoint, {
        htmlBody: message.htmlBody,
        idempotencyKey: message.idempotencyKey,
        subject: message.subject,
        to: message.to,
        // The Mailer takes a LIST of { filename, mimeType, data }, not the single
        // { bytes, name } this app carries — it accepts up to ten of them and knows
        // nothing about invoices. The mapping lives here rather than at the call sites,
        // which have one PDF and should not have to know that.
        ...(message.attachment === undefined
          ? {}
          : {
              attachments: [
                {
                  data: message.attachment.bytes,
                  filename: message.attachment.name,
                  mimeType: 'application/pdf',
                },
              ],
            }),
        ...(message.cc === undefined ? {} : { cc: message.cc }),
        ...(message.name === undefined ? {} : { name: message.name }),
        ...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
      })
    },
  }
}
