import type { Supplier } from '../domain/invoice.ts'
import type { SettingsRow } from './schema.generated.ts'

/** The association's own columns, named the same in `settings` and in `issuing_parties`. */
export type SupplierColumns = Pick<
  SettingsRow,
  | 'supplier_account_number'
  | 'supplier_city'
  | 'supplier_email'
  | 'supplier_iban'
  | 'supplier_ico'
  | 'supplier_name'
  | 'supplier_registration'
  | 'supplier_street'
  | 'supplier_web'
  | 'supplier_zip'
>

export function supplierFrom(row: SupplierColumns): Supplier {
  return {
    accountNumber: row.supplier_account_number,
    city: row.supplier_city,
    email: row.supplier_email,
    iban: row.supplier_iban,
    ico: row.supplier_ico,
    name: row.supplier_name,
    registration: row.supplier_registration,
    street: row.supplier_street,
    web: row.supplier_web,
    zip: row.supplier_zip,
  }
}

export function supplierColumns(supplier: Supplier): SupplierColumns {
  return {
    supplier_account_number: supplier.accountNumber,
    supplier_city: supplier.city,
    supplier_email: supplier.email,
    supplier_iban: supplier.iban,
    supplier_ico: supplier.ico,
    supplier_name: supplier.name,
    supplier_registration: supplier.registration,
    supplier_street: supplier.street,
    supplier_web: supplier.web,
    supplier_zip: supplier.zip,
  }
}
