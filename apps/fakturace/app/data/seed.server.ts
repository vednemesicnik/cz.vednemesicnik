import type { Database } from 'remix/data-table'

import type { Settings } from '../domain/invoice.ts'
import { writeCustomer } from './customers.server.ts'
import { createSeedSettings, type RepositoryState } from './fixtures.server.ts'
import { writeInvoice } from './invoice-writing.server.ts'
import { raiseLedger, reconcileLedger } from './number-ledger.server.ts'
import { writePlan } from './recurrence-rows.server.ts'
import { hasSettings, writeSettings } from './settings.server.ts'
import { writeInTurn } from './turn.server.ts'

/**
 * The settings of a new production database: the first versions of what the association writes
 * once (the templates, the VAT note, the units) and nothing of who it is. Made-up details would
 * satisfy the check that refuses an invoice without an IBAN, and the first real invoice would send
 * a customer to pay an account that does not exist.
 */
function blankSettings(): Settings {
  let defaults = createSeedSettings()
  return {
    ...defaults,
    invoice: { ...defaults.invoice, footer: '' },
    supplier: {
      accountNumber: '',
      city: '',
      email: '',
      iban: '',
      ico: '',
      name: '',
      registration: '',
      street: '',
      web: '',
      zip: '',
    },
  }
}

/* The customers and their rules come before the invoices, which refer to both. */
async function writeState(transaction: Database, state: RepositoryState): Promise<void> {
  await writeSettings(transaction, state.settings)
  for (let customer of state.customers) await writeCustomer(transaction, customer)
  for (let plan of state.recurrences) await writePlan(transaction, plan)
  for (let invoice of state.invoices) await writeInvoice(transaction, invoice)
  await raiseLedger(transaction, state.ledger)
}

/**
 * Makes a migrated database ready for the store: gives an empty one its settings, and raises the
 * number ledger over the numbers the invoices hold. An app awaits it before its first request.
 *
 * @param seed What an empty database is filled with, `null` for none of it. A database that has
 *   its settings already is left as it is.
 */
export function prepareDatabase(database: Database, seed: RepositoryState | null): Promise<void> {
  return writeInTurn(database, async (transaction) => {
    if (!(await hasSettings(transaction))) {
      if (seed === null) await writeSettings(transaction, blankSettings())
      else await writeState(transaction, seed)
    }
    await reconcileLedger(transaction)
  })
}
