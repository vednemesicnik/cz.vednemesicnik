import { ASSOCIATION_NAME } from '@vednemesicnik/server-kit/mail/house-ending.server.ts'
import {
  createMailer,
  isPermanentRefusal,
  type MailMessage,
  type MailResult,
} from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  DEFAULT_RETRY_DELAY_MS,
  delay,
  gasFailure,
  type GasFailure,
  MAX_ATTEMPTS,
  type SignedEndpoint,
} from './signed-request.server.ts'

/**
 * Sending an invoice e-mail through the kit's Mailer (`SCRIPT__Mail__Send`), deployed under the
 * account the invoices come from. The suite and the fake app send through `fake-services.server.ts`.
 *
 * The bytes of the attachment travel in the message: that deployment holds no Drive scope, so a
 * leaked secret of it reads no invoice ever filed.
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
   * The same value on every attempt at one logical send, so that a repeat mails nobody.
   *
   * Deliberately not derived from the message. Sending an invoice, then sending it again
   * after a bounced address is repaired, is two different sends with byte-identical
   * content — both must reach the customer, so a content hash would collapse them. Only
   * the caller knows which is which.
   */
  idempotencyKey: string
  /** The name before the address, `8a`'s *"Vedneměsíčník, z. s. <fakturace@…>"*. */
  name?: string
  replyTo?: string
  subject: string
  to: string
}

export type MailSend = {
  send(message: InvoiceMessage): Promise<{ ok: true } | GasFailure>
}

/** A PDF attached goes up slowly, and a cold start of the script alone takes 2–4 s. */
const SEND_TIMEOUT_MS = 30_000

function mailMessage({ attachment, name, ...message }: InvoiceMessage): MailMessage {
  return {
    ...message,
    name: name ?? ASSOCIATION_NAME,
    ...(attachment === undefined
      ? {}
      : {
          attachments: [
            {
              data: attachment.bytes,
              filename: attachment.name,
              mimeType: 'application/pdf',
            },
          ],
        }),
  }
}

/**
 * A refusal of the Mailer is a word of its own (`invalid_recipient`); anything else is the reason
 * why its answer never came, such as `HTTP 404` or a timeout.
 */
function failureFrom(result: MailResult & { ok: false }): GasFailure {
  let failure = gasFailure(/^[a-z_]+$/.test(result.error) ? result.error : 'unreachable')
  return isPermanentRefusal(result) ? { ...failure, retryable: false } : failure
}

/**
 * @param endpoint `null` for a service without an address, which only a development app has: it
 *   answers as one that cannot be reached.
 */
export function createAppsScriptMailSend(endpoint: SignedEndpoint | null): MailSend {
  if (endpoint === null) return { send: async () => gasFailure('unreachable') }
  let mailer = createMailer(endpoint, { timeoutMs: endpoint.timeoutMs ?? SEND_TIMEOUT_MS })

  return {
    async send(invoiceMessage) {
      let message = mailMessage(invoiceMessage)
      let failure = gasFailure('unreachable')

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        if (attempt > 1) await delay(endpoint.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS)

        let result = await mailer(message)
        if (result.ok) return result
        failure = failureFrom(result)
        if (!failure.retryable) return failure
      }
      return failure
    },
  }
}
