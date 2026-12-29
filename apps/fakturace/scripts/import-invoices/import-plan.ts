import type { Customer, CustomerId } from '../../app/domain/customer.ts'
import { parseDocumentNumber } from '../../app/domain/invoice-number.ts'
import type { CustomerRecords } from './customer-records.ts'
import type { Finding } from './finding.ts'
import { buildCustomer } from './imported-invoice.ts'
import type { InvoiceRecords, SheetInvoice } from './invoice-records.ts'
import { findUnnamedIssuers, type IssuerNames } from './issuer-names.ts'
import type { StoredRecords } from './stored-records.ts'

/** What an import adds to what Fakturace holds. */
export type ImportPlan = {
  /** The customer of each added invoice by its number, `null` when none is certain. */
  customerIds: ReadonlyMap<string, CustomerId | null>
  customers: Customer[]
  invoices: SheetInvoice[]
  issuerNames: IssuerNames
  /** How many invoices of the spreadsheet Fakturace has already. */
  known: number
  notices: Finding[]
  problems: Finding[]
}

/** Works out what is new. What Fakturace has already is left as it is, whatever the sheet says. */
export function planImport(
  invoiceRecords: InvoiceRecords,
  customerRecords: CustomerRecords,
  stored: StoredRecords,
  givenNames: IssuerNames,
): ImportPlan {
  let numbers = new Set(stored.numbers)
  let invoices = invoiceRecords.invoices.filter(({ number }) => !numbers.has(number))
  let customerNames = new Set(stored.customers.map(({ name }) => name))
  let customers = customerRecords.customers
    .filter(({ party }) => !customerNames.has(party.name))
    .map(buildCustomer)
  let issuerNames = new Map([...stored.personNames, ...givenNames])

  let customerIdOf = createCustomerLookup([...stored.customers, ...customers])
  let customerIds = new Map(
    invoices.map((invoice) => [invoice.number, customerIdOf(invoice.customer)]),
  )
  let unlinked = invoices.filter(({ number }) => customerIds.get(number) === null)

  return {
    customerIds,
    customers,
    invoices,
    issuerNames,
    known: invoiceRecords.invoices.length - invoices.length,
    notices: unlinked.map(({ row }) => ({
      column: 'Odběratel',
      message: 'no customer is certainly the one, so the invoice will be under none.',
      row,
      sheet: 'Faktury',
    })),
    problems: [
      ...findTakenPlaces(invoices, stored.numbers),
      ...findUnnamedIssuers(invoices, issuerNames),
    ],
  }
}

type KnownCustomer = Pick<Customer, 'id' | 'identificationNumber' | 'name'>

/**
 * Finds the customer of an invoice by the name, which is what the spreadsheet went by, and one
 * renamed since by the IČO. Two customers alike are nobody.
 */
function createCustomerLookup(
  customers: readonly KnownCustomer[],
): (party: Pick<KnownCustomer, 'identificationNumber' | 'name'>) => CustomerId | null {
  let byName = Map.groupBy(customers, ({ name }) => name)
  let byIco = Map.groupBy(customers, ({ identificationNumber }) => identificationNumber)
  let onlyOne = (found: readonly KnownCustomer[] = []) => (found.length === 1 ? found[0]!.id : null)

  return ({ identificationNumber, name }) => {
    if (byName.has(name)) return onlyOne(byName.get(name))
    return identificationNumber === '' ? null : onlyOne(byIco.get(identificationNumber))
  }
}

/** `2027004` and `20270004` are the same place in the series of 2027, so both cannot stand. */
function findTakenPlaces(
  invoices: readonly SheetInvoice[],
  storedNumbers: readonly string[],
): Finding[] {
  let placeOf = (number: string) => {
    let parsed = parseDocumentNumber(number)
    return parsed === null ? number : `${parsed.year}:${parsed.sequence}`
  }
  let taken = new Set(storedNumbers.map(placeOf))
  return invoices
    .filter(({ number }) => taken.has(placeOf(number)))
    .map(({ row }) => ({
      column: 'Číslo faktury',
      message: 'Fakturace has issued an invoice in this place of the series.',
      row,
      sheet: 'Faktury',
    }))
}
