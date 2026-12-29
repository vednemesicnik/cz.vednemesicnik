import type { AccountingExport } from './accounting-export.server.ts'
import {
  createAppsScriptAccountingExport,
  createLocalAccountingExport,
} from './accounting-export.server.ts'
import type { DatabaseBackup } from './database-backup.server.ts'
import {
  createAppsScriptDatabaseBackup,
  createLocalDatabaseBackup,
} from './database-backup.server.ts'
import type { MailBounces } from './mail-bounces.server.ts'
import { createAppsScriptMailBounces, createLocalMailBounces } from './mail-bounces.server.ts'
import type { MailSend } from './mail-send.server.ts'
import { createAppsScriptMailSend, createLocalMailSend } from './mail-send.server.ts'
import type { InvoicePdf } from './invoice-pdf.server.ts'
import { createAppsScriptInvoicePdf, createLocalInvoicePdf } from './invoice-pdf.server.ts'

/**
 * Picks which implementation of each Google primitive the app runs on.
 *
 * The same rule `app/auth/environment.server.ts` enforces, and worth restating because it
 * is the whole point of this file: **production never silently falls back.** A missing
 * variable throws at boot, where somebody will notice. The failure mode being prevented
 * here is a production deploy that quietly writes invoices into `tmp/` and posts no mail
 * at all, while every screen reports success.
 *
 * Outside production both default to `local`, so a fresh checkout runs with no Google
 * project, no deployed scripts and no risk of mailing a real customer.
 */

const isProduction = process.env.NODE_ENV === 'production'

function required(name: string): string {
  let value = process.env[name]
  if (value === undefined || value === '') {
    throw new Error(`Chybí povinná proměnná prostředí ${name}.`)
  }
  return value
}

function mode(name: string): string {
  return process.env[name] ?? (isProduction ? '' : 'local')
}

/** Builds the PDF primitive named by `INVOICE_PDF_MODE`. */
export function createInvoicePdf(): InvoicePdf {
  let selected = mode('INVOICE_PDF_MODE')

  if (selected === 'apps-script') {
    return createAppsScriptInvoicePdf({
      secret: required('GAS_INVOICE_PDF_SECRET'),
      url: required('GAS_INVOICE_PDF_URL'),
    })
  }

  if (selected === 'local') {
    return createLocalInvoicePdf({ directory: process.env['INVOICE_PDF_DIRECTORY'] })
  }

  throw new Error(`INVOICE_PDF_MODE musí být "local" nebo "apps-script" (dostalo "${selected}").`)
}

/**
 * Builds the sending primitive named by `INVOICE_DELIVERY_MODE`.
 *
 * One mode still selects both mail primitives. They are separate deployments with separate
 * secrets, but running one against Google while the other writes to `tmp/` is a
 * configuration nobody wants and every screen would report as working.
 */
export function createMailSend(): MailSend {
  let selected = mode('INVOICE_DELIVERY_MODE')

  if (selected === 'apps-script') {
    return createAppsScriptMailSend({
      secret: required('GAS_MAIL_SEND_SECRET'),
      url: required('GAS_MAIL_SEND_URL'),
    })
  }

  if (selected === 'local') {
    return createLocalMailSend({ directory: process.env['INVOICE_MAIL_DIRECTORY'] })
  }

  throw new Error(
    `INVOICE_DELIVERY_MODE musí být "local" nebo "apps-script" (dostalo "${selected}").`,
  )
}

/**
 * Builds the backup primitive named by `DATABASE_BACKUP_MODE`.
 *
 * Its own mode rather than a share of another one: the backup is separate from every
 * other primitive on purpose — one leaked secret must not reach both the archive and the
 * way back — and a mode it shared would make it possible to turn the archive on while the
 * way back quietly writes into `tmp/`.
 */
export function createDatabaseBackup(): DatabaseBackup {
  let selected = mode('DATABASE_BACKUP_MODE')

  if (selected === 'apps-script') {
    return createAppsScriptDatabaseBackup({
      secret: required('GAS_DATABASE_BACKUP_SECRET'),
      url: required('GAS_DATABASE_BACKUP_URL'),
      // A snapshot is megabytes where a render is kilobytes, so the whole exchange is
      // given longer than the 30 s everything else settles for. Nobody is waiting at a
      // screen for it, and a timeout here means a night with no backup.
      timeoutMs: 120_000,
    })
  }

  if (selected === 'local') {
    return createLocalDatabaseBackup({ directory: process.env['DATABASE_BACKUP_DIRECTORY'] })
  }

  throw new Error(
    `DATABASE_BACKUP_MODE musí být "local" nebo "apps-script" (dostalo "${selected}").`,
  )
}

/**
 * Builds the accounting export named by `ACCOUNTING_EXPORT_MODE`.
 *
 * Its own mode, like the backup's and for a related reason: this is the one artefact the
 * app deliberately shares outside itself, and whether it is really being shared — or
 * written into `tmp/` where nobody will look — should be answerable from one variable.
 */
export function createAccountingExport(): AccountingExport {
  let selected = mode('ACCOUNTING_EXPORT_MODE')

  if (selected === 'apps-script') {
    return createAppsScriptAccountingExport({
      secret: required('GAS_ACCOUNTING_EXPORT_SECRET'),
      url: required('GAS_ACCOUNTING_EXPORT_URL'),
      // A year of rows is larger than a render and smaller than a snapshot, and writing a
      // sheet row by row is slower than it looks from here.
      timeoutMs: 60_000,
    })
  }

  if (selected === 'local') {
    return createLocalAccountingExport({ directory: process.env['ACCOUNTING_EXPORT_DIRECTORY'] })
  }

  throw new Error(
    `ACCOUNTING_EXPORT_MODE musí být "local" nebo "apps-script" (dostalo "${selected}").`,
  )
}

/** Builds the bounce-reading primitive named by `INVOICE_DELIVERY_MODE`. */
export function createMailBounces(): MailBounces {
  let selected = mode('INVOICE_DELIVERY_MODE')

  if (selected === 'apps-script') {
    return createAppsScriptMailBounces({
      secret: required('GAS_MAIL_BOUNCES_SECRET'),
      url: required('GAS_MAIL_BOUNCES_URL'),
    })
  }

  if (selected === 'local') {
    return createLocalMailBounces()
  }

  throw new Error(
    `INVOICE_DELIVERY_MODE musí být "local" nebo "apps-script" (dostalo "${selected}").`,
  )
}
