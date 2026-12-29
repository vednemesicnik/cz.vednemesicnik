import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { DocumentSeries, NumberLedger } from '../domain/invoice-number.ts'
import {
  allocateDocumentNumber,
  createNumberLedger,
  ledgerKey,
  reconcileNumberLedger,
} from '../domain/invoice-number.ts'
import { numberLedger } from './schema.generated.ts'

/* The highest number each series has given out, by year (`domain/invoice-number.ts`). */

async function readLedger(database: Database): Promise<NumberLedger> {
  let rows = await database.findMany(numberLedger)
  return createNumberLedger(rows.map((row) => [ledgerKey(row.series, row.year), row.sequence]))
}

/** Raises a mark, and never lowers one. */
async function raiseMark(
  transaction: Database,
  series: DocumentSeries,
  year: number,
  sequence: number,
): Promise<void> {
  await transaction.exec(
    sql`INSERT INTO number_ledger (series, year, sequence) VALUES (${series}, ${year}, ${sequence})
        ON CONFLICT (series, year) DO UPDATE SET sequence = max(number_ledger.sequence, excluded.sequence)`,
  )
}

/** Raises every mark of `ledger`. */
export async function raiseLedger(transaction: Database, ledger: NumberLedger): Promise<void> {
  for (let [key, sequence] of ledger) {
    let [series, year] = key.split(':')
    await raiseMark(transaction, series as DocumentSeries, Number(year), sequence)
  }
}

/**
 * Raises the marks over every number an invoice holds, so that none can be given out twice in a
 * database filled from elsewhere.
 */
export async function reconcileLedger(transaction: Database): Promise<void> {
  let result = await transaction.exec(sql`SELECT number FROM invoices WHERE number IS NOT NULL`)
  let numbers = (result.rows ?? []).map((row) => String(row['number']))
  await raiseLedger(transaction, reconcileNumberLedger(await readLedger(transaction), numbers))
}

/**
 * Gives out the next number of a series. The document that takes it has to be stored in the same
 * transaction: rolled back, the number is free again and the series has no gap.
 */
export async function allocateNumber(
  transaction: Database,
  series: DocumentSeries,
  year: number,
): Promise<string> {
  let allocation = allocateDocumentNumber(await readLedger(transaction), series, year)
  await raiseMark(transaction, series, year, allocation.ledger.get(ledgerKey(series, year))!)
  return allocation.number
}
