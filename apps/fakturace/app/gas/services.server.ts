import { type Environment, gasEndpoint } from '../environment.server.ts'
import {
  type AccountingExport,
  createAppsScriptAccountingExport,
} from './accounting-export.server.ts'
import { createAppsScriptDatabaseBackup, type DatabaseBackup } from './database-backup.server.ts'
import { createAppsScriptInvoicePdf, type InvoicePdf } from './invoice-pdf.server.ts'
import { createAppsScriptMailBounces, type MailBounces } from './mail-bounces.server.ts'
import { createAppsScriptMailSend, type MailSend } from './mail-send.server.ts'
import type { SignedEndpoint } from './signed-request.server.ts'

/** What the app has Google do for it, each a deployment of Apps Script with its own secret. */
export type GasServices = {
  accounting: AccountingExport
  backup: DatabaseBackup
  bounces: MailBounces
  mail: MailSend
  pdf: InvoicePdf
}

/*
 * How long a call may take where the 30 seconds of `postSigned` are too few: a snapshot is
 * megabytes where a render is kilobytes, and a year of rows is written into a sheet slowly.
 * Nobody waits at a screen for either.
 */
const BACKUP_TIMEOUT_MS = 120_000
const ACCOUNTING_TIMEOUT_MS = 60_000

function withTimeout(endpoint: SignedEndpoint | null, timeoutMs: number): SignedEndpoint | null {
  return endpoint === null ? null : { ...endpoint, timeoutMs }
}

/** The services the variables name; one without an address answers that it is unavailable. */
export function createGasServices(environment: Environment): GasServices {
  return {
    accounting: createAppsScriptAccountingExport(
      withTimeout(gasEndpoint(environment, 'ACCOUNTING_EXPORT'), ACCOUNTING_TIMEOUT_MS),
    ),
    backup: createAppsScriptDatabaseBackup(
      withTimeout(gasEndpoint(environment, 'DATABASE_BACKUP'), BACKUP_TIMEOUT_MS),
    ),
    bounces: createAppsScriptMailBounces(gasEndpoint(environment, 'MAIL_BOUNCES')),
    mail: createAppsScriptMailSend(gasEndpoint(environment, 'MAIL_SEND')),
    pdf: createAppsScriptInvoicePdf(gasEndpoint(environment, 'INVOICE_PDF')),
  }
}
