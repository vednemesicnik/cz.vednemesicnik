import { type Environment, gasEndpoint } from '../environment.server.ts'
import { createAppsScriptInvoicePdf, type InvoicePdf } from './invoice-pdf.server.ts'
import { createAppsScriptMailBounces, type MailBounces } from './mail-bounces.server.ts'
import { createAppsScriptMailSend, type MailSend } from './mail-send.server.ts'

/** What the app has Google do for it, each a deployment of Apps Script with its own secret. */
export type GasServices = {
  /** `null` while the variables of its script are not set. */
  bounces: MailBounces | null
  mail: MailSend
  pdf: InvoicePdf
}

/** The services the variables name; one without an address answers that it is unavailable. */
export function createGasServices(environment: Environment): GasServices {
  let mailbox = gasEndpoint(environment, 'MAIL_BOUNCES')
  return {
    bounces: mailbox === null ? null : createAppsScriptMailBounces(mailbox),
    mail: createAppsScriptMailSend(gasEndpoint(environment, 'MAIL_SEND')),
    pdf: createAppsScriptInvoicePdf(gasEndpoint(environment, 'INVOICE_PDF')),
  }
}
