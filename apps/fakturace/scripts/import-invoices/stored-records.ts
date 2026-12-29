import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { customers, people } from '../../app/data/schema.generated.ts'
import type { CustomerId } from '../../app/domain/customer.ts'

/** What Fakturace holds already and the import has to fit. */
export type StoredRecords = {
  customers: { id: CustomerId; identificationNumber: string; name: string }[]
  /** The numbers of its invoices, those it issued and those imported before. */
  numbers: string[]
  /** What the people who have signed in are called, by their address. */
  personNames: ReadonlyMap<string, string>
}

export async function readStoredRecords(database: Database): Promise<StoredRecords> {
  let numbers = await database.exec(
    sql`SELECT number FROM invoices WHERE series = 'invoice' AND number IS NOT NULL ORDER BY number`,
  )
  return {
    customers: (await database.findMany(customers)).map((row) => ({
      id: row.id,
      identificationNumber: row.identification_number,
      name: row.name,
    })),
    numbers: (numbers.rows ?? []).map((row) => String(row['number'])),
    personNames: new Map(
      (await database.findMany(people)).map((row) => [row.email, row.display_name]),
    ),
  }
}
