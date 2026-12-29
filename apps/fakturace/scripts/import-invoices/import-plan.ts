import type { Customer, CustomerId } from '../../app/domain/customer.ts'
import { parseDocumentNumber } from '../../app/domain/invoice-number.ts'
import { isWellFormedIco } from '../../app/domain/public/registry.ts'
import type { CustomerRecords, SheetCustomer } from './customer-records.ts'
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
  let { added, disputed, renamed, uncertain } = matchCustomers(
    customerRecords.customers,
    stored.customers,
  )
  let customers = added.map(buildCustomer)
  let issuerNames = new Map([...stored.personNames, ...givenNames])

  let customerIdOf = createCustomerLookup([...stored.customers, ...customers], renamed, disputed)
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
    notices: [
      ...uncertain.map(({ party, row }): Finding => {
        let message = renamed.has(party.name)
          ? 'Fakturace has this IČO under another name, so the customer there is taken.'
          : 'Fakturace has this IČO under other names, so add the customer there by hand if it is not one of them.'
        return { column: 'Název', message, row, sheet: 'Odběratelé' }
      }),
      ...unlinked.map(({ row }): Finding => {
        let message = 'no customer is certainly the one, so the invoice will be under none.'
        return { column: 'Odběratel', message, row, sheet: 'Faktury' }
      }),
    ],
    problems: [
      ...findTakenPlaces(invoices, stored.numbers),
      ...findUnnamedIssuers(invoices, issuerNames),
    ],
  }
}

type KnownCustomer = Pick<Customer, 'id' | 'identificationNumber' | 'name'>

/**
 * Tells the customers Fakturace does not have from those it has under another name, as after
 * somebody renamed one there. The IČO tells them, and it adds nobody whose IČO Fakturace has under
 * a name the spreadsheet does not know: a customer twice is harder to put right than one missing.
 */
function matchCustomers(
  customers: readonly SheetCustomer[],
  storedCustomers: readonly KnownCustomer[],
): {
  added: SheetCustomer[]
  /** The IČO that belong to several customers in one of the two, so nobody can tell which is which. */
  disputed: ReadonlySet<string>
  /** The customers in Fakturace, by the names the spreadsheet has for them. */
  renamed: ReadonlyMap<string, CustomerId>
  /** Those not added because of their IČO, the renamed ones among them. */
  uncertain: SheetCustomer[]
} {
  let sheetNames = new Set(customers.map(({ party }) => party.name))
  let storedNames = new Set(storedCustomers.map(({ name }) => name))
  let unknown = customers.filter(({ party }) => !storedNames.has(party.name))
  let strangers = Map.groupBy(
    storedCustomers.filter(({ name }) => !sheetNames.has(name)),
    ({ identificationNumber }) => identificationNumber,
  )
  let isUncertain = ({ party }: SheetCustomer) =>
    isWellFormedIco(party.identificationNumber) && strangers.has(party.identificationNumber)

  let uncertain = unknown.filter(isUncertain)
  let disputed = new Set<string>()
  let renamed = new Map<string, CustomerId>()
  for (let [ico, alike] of Map.groupBy(uncertain, ({ party }) => party.identificationNumber)) {
    let found = strangers.get(ico) ?? []
    if (alike.length === 1 && found.length === 1) renamed.set(alike[0]!.party.name, found[0]!.id)
    else disputed.add(ico)
  }
  return {
    added: unknown.filter((customer) => !isUncertain(customer)),
    disputed,
    renamed,
    uncertain,
  }
}

/**
 * Finds the customer of an invoice by the name, which is what the spreadsheet went by, and one
 * renamed since by the IČO. Two customers alike are nobody.
 */
function createCustomerLookup(
  customers: readonly KnownCustomer[],
  renamed: ReadonlyMap<string, CustomerId>,
  disputed: ReadonlySet<string>,
): (party: Pick<KnownCustomer, 'identificationNumber' | 'name'>) => CustomerId | null {
  let byName = Map.groupBy(customers, ({ name }) => name)
  let byIco = Map.groupBy(customers, ({ identificationNumber }) => identificationNumber)
  let onlyOne = (found: readonly KnownCustomer[] = []) => (found.length === 1 ? found[0]!.id : null)

  return ({ identificationNumber, name }) => {
    if (byName.has(name)) return onlyOne(byName.get(name))
    let renamedId = renamed.get(name)
    if (renamedId !== undefined) return renamedId
    if (!isWellFormedIco(identificationNumber) || disputed.has(identificationNumber)) return null
    return onlyOne(byIco.get(identificationNumber))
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
