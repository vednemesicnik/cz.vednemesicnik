import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * Sending an invoice e-mail.
 *
 * Two implementations behind one type, the same shape `AuthorizationCheck` uses:
 *
 * - **apps-script** — `SCRIPT__Mail__Send`, deployed under the Workspace account that
 *   invoices should come from. A web app sends as the account that executes it, so that
 *   deployment *is* the From address. The same source ships under several accounts as
 *   separate projects; `GAS_MAIL_SEND_URL` picks which one this app talks to.
 * - **local** — writes each message to disk instead of sending it. For development, where
 *   a bug that mails a real customer is not a recoverable mistake.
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

export function createAppsScriptMailSend(endpoint: SignedEndpoint): MailSend {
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

/**
 * The development stand-in: every message lands in a file instead of an inbox.
 *
 * Written as `.eml`-ish text rather than JSON so it opens in a mail client and renders
 * like what the customer would have received — which is the point of looking at it. The
 * attachment is recorded by name and size only; its base64 would bury the message it is
 * attached to.
 */
export function createLocalMailSend(options: { directory?: string } = {}): MailSend {
  let directory = resolve(options.directory ?? './tmp/mail')
  let sequence = 0
  // Honoured locally too, so development behaves the way production does — a stand-in
  // that mails twice where the real one would not teaches the wrong thing.
  let remembered = new Set<string>()

  return {
    async send(message) {
      if (remembered.has(message.idempotencyKey)) {
        return { idempotent: true, ok: true }
      }
      remembered.add(message.idempotencyKey)

      sequence += 1

      let attachment = message.attachment
      let lines = [
        // Only the display name. The address is whichever account the deployment runs
        // under, which this side never learns — inventing one here would be a fake in a
        // file whose whole job is to show what really went out.
        ...(message.name === undefined ? [] : [`From: ${message.name}`]),
        `To: ${message.to}`,
        ...(message.cc === undefined ? [] : [`Cc: ${message.cc}`]),
        ...(message.replyTo === undefined ? [] : [`Reply-To: ${message.replyTo}`]),
        `Subject: ${message.subject}`,
        'Content-Type: text/html; charset=utf-8',
        ...(attachment === undefined
          ? []
          : [
              `Attachment: ${attachment.name} (${Buffer.from(attachment.bytes, 'base64').length} B)`,
            ]),
        '',
        message.htmlBody,
        '',
      ]

      mkdirSync(directory, { recursive: true })
      // Zero-padded so the folder reads in the order things were sent rather than
      // 1, 10, 2 — the same trap the payment ids hit in the repository.
      let name = `${String(sequence).padStart(4, '0')}-${message.to.replace(/[^\w.@-]/g, '_')}.eml`
      writeFileSync(join(directory, name), lines.join('\n'), 'utf8')

      console.log(`[mail] ${message.to} — "${message.subject}" → tmp/mail/${name}`)

      return { ok: true }
    },
  }
}
