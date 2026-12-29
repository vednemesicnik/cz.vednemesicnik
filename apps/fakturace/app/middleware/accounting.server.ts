import type { AccountingExport } from '../gas/accounting-export.server.ts'
import { createAccountingExport } from '../gas/environment.server.ts'

/**
 * The one accounting export the process writes through, built on first use.
 *
 * No context key and no middleware, for the reason `defaultMailBounces` gives: nothing in
 * the request path touches this. The sheet is written by a background schedule and read by
 * the accountant in Google, not by any page here.
 *
 * Memoised rather than module-level so that importing this file does not build a primitive
 * as a side effect — and called while the server starts, which keeps
 * `createAccountingExport`'s promise that a misconfigured production process dies at boot.
 */
let shared: AccountingExport | null = null

export function defaultAccountingExport(): AccountingExport {
  shared ??= createAccountingExport()
  return shared
}
