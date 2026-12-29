import type { Finding } from './finding.ts'
import type { SheetInvoice } from './invoice-records.ts'

/** What a person is called on a document, by the address of their account in lower case. */
export type IssuerNames = ReadonlyMap<string, string>

/**
 * The names given on the command line as `address=Name`. `=Name` names whoever issued the invoices
 * with an empty `Vystavil`.
 */
export function readIssuerNames(options: readonly string[]): IssuerNames {
  return new Map(
    options.map((option) => {
      let separator = option.indexOf('=')
      let name = option.slice(separator + 1).trim()
      if (separator === -1 || name === '') {
        throw new Error('--issuer takes an address and a name: --issuer "address=Name".')
      }
      return [option.slice(0, separator).trim().toLowerCase(), name]
    }),
  )
}

/**
 * One problem for each account nobody has named, at its first row. The spreadsheet keeps an account
 * where the document printed a name, and a document of nobody cannot be listed.
 */
export function findUnnamedIssuers(
  invoices: readonly SheetInvoice[],
  names: IssuerNames,
): Finding[] {
  let rowsOf = Map.groupBy(
    invoices.filter((invoice) => !names.has(invoice.issuedBy)),
    (invoice) => invoice.issuedBy,
  )
  return [...rowsOf].map(([address, [first, ...others]]) => {
    let more = others.length === 0 ? '' : ` The same holds for ${others.length} more.`
    let option = address === '' ? '--issuer "=Name"' : '--issuer "address=Name"'
    let message = `nobody is known by this account, name them with ${option}.${more}`
    return { column: 'Vystavil', message, row: first?.row, sheet: 'Faktury' }
  })
}
