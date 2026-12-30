import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type {
  Customer,
  CustomerAudit,
  CustomerDraft,
  CustomerId,
  CustomerSummary,
} from '../domain/customer.ts'
import { completedBillingParty, isDeletable, summariseCustomer } from '../domain/customer.ts'
import { today } from '../domain/dates.ts'
import type { Invoice } from '../domain/invoice.ts'
import type { Author } from '../domain/person.ts'
import { authorFrom } from './author-columns.ts'
import { repositoryError } from './invoice-repository.ts'
import { readInvoices } from './invoice-rows.server.ts'
import { applyRecurrencePause } from './invoice-transitions.ts'
import { writeInvoice } from './invoice-writing.server.ts'
import { readPlans, writePlan } from './recurrence-rows.server.ts'
import { type CustomersRow, customers, invoices, recurrencePlans } from './schema.generated.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

export type CustomerStore = {
  /** `by` is stamped into *Založeno*; the form never sends it, so it cannot send a lie. */
  createCustomer(draft: CustomerDraft, by: Author): Promise<Customer>
  /**
   * Throws away a customer nobody ever billed: one with no invoice and no rule (`isDeletable`).
   * Any other is archived, because its documents have to stay findable. Refused here and not only
   * on the screen, which can be out of date by the time the button is pressed.
   */
  deleteCustomer(id: CustomerId): Promise<void>
  getCustomer(id: CustomerId): Promise<Customer | null>
  /** Not archived, in name order: for the invoice form's picker. */
  listCustomers(): Promise<Customer[]>
  /** Every customer with its figures, the largest debt first. */
  listCustomerSummaries(year: number, reference: Temporal.PlainDate): Promise<CustomerSummary[]>
  /**
   * Takes a customer out of the pickers, and pauses their standing orders as `by`.
   *
   * **Restoring does not resume them.** The design says both on three screens: *"Vrácením z archivu
   * se samy nerozjedou — pozastavené pravidlo musíte zapnout"*. Skipping archived customers when
   * invoices are written would keep the first half alone, and restoring one would start invoicing
   * them again without a word.
   */
  setCustomerArchived(id: CustomerId, archived: boolean, by: Author): Promise<Customer>
  /**
   * `by` is stamped into *Změněno*; who created the record stays. An address that is whole now goes
   * onto the customer's drafts that lack it (`completedBillingParty`).
   */
  updateCustomer(id: CustomerId, draft: CustomerDraft, by: Author): Promise<Customer>
}

function auditFrom(
  on: string | null,
  name: string | null,
  personId: string | null,
): CustomerAudit | null {
  return on === null ? null : { by: authorFrom(name, personId), on: Temporal.PlainDate.from(on) }
}

function customerFrom(row: CustomersRow): Customer {
  return {
    archived: row.is_archived,
    ccEmail: row.cc_email,
    city: row.city,
    contactName: row.contact_name,
    created: auditFrom(row.created_on, row.created_by, row.created_by_person_id),
    delivery: row.delivery,
    dueDays: row.due_days,
    email: row.email,
    founder: row.founder,
    id: row.id,
    identificationNumber: row.identification_number,
    name: row.name,
    note: row.note,
    payment: row.payment,
    phone: row.phone,
    rounding: row.rounding,
    street: row.street,
    taxNumber: row.tax_number,
    updated: auditFrom(row.updated_on, row.updated_by, row.updated_by_person_id),
    zip: row.zip,
  }
}

export async function findCustomer(database: Database, id: CustomerId): Promise<Customer | null> {
  let row = await database.find(customers, id)
  return row === null ? null : customerFrom(row)
}

/** The customer, or a refusal the user can read. */
export async function requireCustomer(database: Database, id: CustomerId): Promise<Customer> {
  let customer = await findCustomer(database, id)
  if (customer === null) throw repositoryError('Odběratel neexistuje.')
  return customer
}

/** Stores a customer as it is, new or known, in the transaction it is given. */
export async function writeCustomer(transaction: Database, customer: Customer): Promise<void> {
  await transaction.query(customers).upsert({
    cc_email: customer.ccEmail,
    city: customer.city,
    contact_name: customer.contactName,
    created_by: customer.created?.by.name ?? null,
    created_by_person_id: customer.created?.by.personId ?? null,
    created_on: customer.created?.on.toString() ?? null,
    delivery: customer.delivery,
    due_days: customer.dueDays,
    email: customer.email,
    founder: customer.founder,
    id: customer.id,
    identification_number: customer.identificationNumber,
    is_archived: customer.archived,
    name: customer.name,
    note: customer.note,
    payment: customer.payment,
    phone: customer.phone,
    rounding: customer.rounding,
    street: customer.street,
    tax_number: customer.taxNumber,
    updated_by: customer.updated?.by.name ?? null,
    updated_by_person_id: customer.updated?.by.personId ?? null,
    updated_on: customer.updated?.on.toString() ?? null,
    zip: customer.zip,
  })
}

export function createCustomerStore(database: Database): CustomerStore {
  return {
    createCustomer(draft, by) {
      return writeInTurn(database, async (transaction) => {
        // Both stamped at creation, so *Změněno* never reads as "never touched" on a record
        // somebody has typed.
        let stamp = { by, on: today() }
        let customer: Customer = {
          ...draft,
          archived: false,
          created: stamp,
          id: newRowId(),
          updated: stamp,
        }
        await writeCustomer(transaction, customer)
        return customer
      })
    },

    deleteCustomer(id) {
      return writeInTurn(database, async (transaction) => {
        await requireCustomer(transaction, id)
        let billed = await transaction.count(invoices, { where: { customer_id: id } })
        let ruled = await transaction.count(recurrencePlans, { where: { customer_id: id } })
        if (!isDeletable(billed, ruled)) {
          throw repositoryError(
            'Odběratel má faktury nebo pravidla — smazat nejde, ale můžete ho archivovat.',
          )
        }
        await transaction.delete(customers, id)
      })
    },

    getCustomer(id) {
      return readInTurn(database, () => findCustomer(database, id))
    },

    async listCustomers() {
      let rows = await readInTurn(database, () =>
        database.findMany(customers, { where: { is_archived: false } }),
      )
      return rows.map(customerFrom).sort((left, right) => left.name.localeCompare(right.name, 'cs'))
    },

    async listCustomerSummaries(year, reference) {
      let { billed, rows } = await readInTurn(database, async () => ({
        billed: await readInvoices(database, sql`i.customer_id IS NOT NULL`),
        rows: await database.findMany(customers),
      }))
      let byCustomer = new Map<CustomerId, Invoice[]>()
      for (let invoice of billed) {
        let known = byCustomer.get(invoice.customerId!)
        if (known === undefined) byCustomer.set(invoice.customerId!, [invoice])
        else known.push(invoice)
      }

      return rows
        .map((row) =>
          summariseCustomer(customerFrom(row), byCustomer.get(row.id) ?? [], year, reference),
        )
        .sort((left, right) => {
          // Debt first, largest first: the list exists to answer "who owes us".
          if (left.outstanding !== right.outstanding) return right.outstanding - left.outstanding
          return left.customer.name.localeCompare(right.customer.name, 'cs')
        })
    },

    setCustomerArchived(id, archived, by) {
      return writeInTurn(database, async (transaction) => {
        let updated = { ...(await requireCustomer(transaction, id)), archived }
        await writeCustomer(transaction, updated)

        if (archived) {
          for (let plan of await readPlans(transaction, sql`customer_id = ${id}`)) {
            // An ended rule issues nothing and refuses a pause.
            if (plan.ended === null) await writePlan(transaction, applyRecurrencePause(plan, by))
          }
        }
        return updated
      })
    },

    updateCustomer(id, draft, by) {
      return writeInTurn(database, async (transaction) => {
        let known = await requireCustomer(transaction, id)
        let customer: Customer = {
          ...draft,
          archived: known.archived,
          created: known.created,
          id,
          updated: { by, on: today() },
        }
        await writeCustomer(transaction, customer)
        await completeDrafts(transaction, known, customer)
        return customer
      })
    },
  }
}

/** Gives the customer's address to their drafts written while it was not whole. */
async function completeDrafts(
  transaction: Database,
  former: Customer,
  current: Customer,
): Promise<void> {
  let drafts = await readInvoices(
    transaction,
    sql`i.status = 'draft' AND i.customer_id = ${current.id}`,
  )
  for (let draft of drafts) {
    let party = completedBillingParty(draft.customer, former, current)
    if (party !== null) await writeInvoice(transaction, { ...draft, customer: party })
  }
}
