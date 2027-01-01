/* Written by `pnpm db:types` from the migrations in db/migrations, never by hand. */
import { column, table, type ColumnBuilder, type TableRow } from 'remix/data-table'

export const accessGroups = table({
  name: 'access_groups',
  columns: {
    id: column.text(),
    email: column.text(),
    name: column.text().nullable(),
    added_at: column.text(),
  },
})

export type AccessGroupsRow = TableRow<typeof accessGroups>

export const administrators = table({
  name: 'administrators',
  columns: {
    id: column.text(),
    email: column.text(),
    added_by: column.text().nullable(),
    added_at: column.text(),
  },
})

export type AdministratorsRow = TableRow<typeof administrators>

export const appAccount = table({
  name: 'app_account',
  columns: {
    id: column.integer(),
    email: column.text(),
    refresh_token: column.text(),
    connected_at: column.text(),
    connected_by: column.text(),
    disconnected_at: column.text().nullable(),
  },
})

export type AppAccountRow = TableRow<typeof appAccount>

export const customers = table({
  name: 'customers',
  columns: {
    id: column.text(),
    cc_email: column.text(),
    city: column.text(),
    contact_name: column.text(),
    created_by: column.text().nullable(),
    created_by_person_id: column.text().nullable(),
    created_on: column.text().nullable(),
    delivery: column.enum(['email', 'in-person', 'post'] as const),
    due_days: column.integer().nullable(),
    email: column.text(),
    founder: column.text(),
    identification_number: column.text(),
    is_archived: column.boolean(),
    name: column.text(),
    note: column.text(),
    payment: column.enum(['bank', 'card', 'cash'] as const),
    phone: column.text(),
    rounding: column.enum(['crowns', 'none', 'tenths'] as const),
    street: column.text(),
    tax_number: column.text(),
    updated_by: column.text().nullable(),
    updated_by_person_id: column.text().nullable(),
    updated_on: column.text().nullable(),
    zip: column.text(),
  },
})

export type CustomersRow = TableRow<typeof customers>

export const documentVersions = table({
  name: 'document_versions',
  columns: {
    id: column.text(),
    invoice_id: column.text(),
    created_at: column.text(),
    created_by: column.text().nullable(),
    created_by_person_id: column.text().nullable(),
    file_id: column.text(),
    file_name: column.text().nullable(),
    file_url: column.text(),
    sha256: column.text(),
    size_bytes: column.integer().nullable(),
    snapshot: column.text(),
    version: column.integer(),
  },
})

export type DocumentVersionsRow = TableRow<typeof documentVersions>

export const invoiceEvents = table({
  name: 'invoice_events',
  columns: {
    id: column.text(),
    invoice_id: column.text(),
    amount: column.integer().nullable(),
    at: column.text(),
    by: column.text().nullable(),
    channel: column.enum(['email', 'in-person', 'post'] as const).nullable(),
    detail: column.text(),
    kind: column.enum([
      'cancelled',
      'created',
      'documentVersioned',
      'edited',
      'issued',
      'paid',
      'payment-edited',
      'payment-removed',
      'refiled',
      'refunded',
      'reminded',
      'restored',
      'returned',
      'sent',
      'unpaid',
      'written-off',
    ] as const),
    occurred_on: column.text().nullable(),
    person_id: column.text().nullable(),
    signer_name: column.text().nullable(),
    signer_standing: column.enum(['outside', 'unverified'] as const).nullable(),
    version: column.integer().nullable(),
  },
})

export type InvoiceEventsRow = TableRow<typeof invoiceEvents>

export const invoiceItems = table({
  name: 'invoice_items',
  columns: {
    invoice_id: column.text(),
    position: column.integer(),
    description: column.text(),
    quantity: column.decimal(15, 6),
    total: column.integer(),
    unit: column.text(),
    unit_price: column.integer(),
  },
  primaryKey: ['invoice_id', 'position'],
})

export type InvoiceItemsRow = TableRow<typeof invoiceItems>

export const invoices = table({
  name: 'invoices',
  columns: {
    id: column.text(),
    act_key: column.text().nullable(),
    cancelled_on: column.text().nullable(),
    corrects_id: column.text().nullable(),
    corrects_number: column.text().nullable(),
    customer_id: column.text().nullable(),
    customer_city: column.text(),
    customer_identification_number: column.text(),
    customer_name: column.text(),
    customer_street: column.text(),
    customer_tax_number: column.text(),
    customer_zip: column.text(),
    delivery: column.enum(['email', 'print'] as const),
    delivery_email: column.text(),
    due_date: column.text(),
    internal_note: column.text(),
    issue_date: column.text(),
    issue_year: column.integer(),
    issued_by: column.text(),
    issuer_hash: column.text(),
    issuer_label: column.enum(['Vystavil', 'Vystavila'] as const),
    note: column.text(),
    number: column.text().nullable(),
    order_number: column.text(),
    payment: column.enum(['bank', 'card', 'cash'] as const),
    printed_on: column.text().nullable(),
    recurrence_id: column.text().nullable(),
    refund_act_key: column.text().nullable(),
    refunded_on: column.text().nullable(),
    reminders: column.integer(),
    returned_key: column.text().nullable(),
    returned_on: column.text().nullable(),
    returned_reason: column.text().nullable(),
    rounding: column.enum(['crowns', 'none', 'tenths'] as const),
    sent_on: column.text().nullable(),
    sent_via: column.enum(['email', 'in-person', 'post'] as const).nullable(),
    series: column.enum(['correction', 'invoice'] as const),
    status: column.enum(['cancelled', 'draft', 'issued', 'sent'] as const),
    total: column.integer(),
    undelivered_at: column.text().nullable(),
    undelivered_reason: column.text().nullable(),
    write_off_key: column.text().nullable(),
    write_off_on: column.text().nullable(),
    write_off_reason: column.text().nullable(),
  },
})

export type InvoicesRow = TableRow<typeof invoices>

export const issuingParties = table({
  name: 'issuing_parties',
  columns: {
    hash: column.text(),
    footer: column.text(),
    has_payment_qr: column.boolean(),
    signature_key: column.text().nullable(),
    signature_file_name: column.text().nullable(),
    supplier_account_number: column.text(),
    supplier_city: column.text(),
    supplier_email: column.text(),
    supplier_iban: column.text(),
    supplier_ico: column.text(),
    supplier_name: column.text(),
    supplier_registration: column.text(),
    supplier_street: column.text(),
    supplier_web: column.text(),
    supplier_zip: column.text(),
    vat_note: column.text(),
  },
  primaryKey: ['hash'],
})

export type IssuingPartiesRow = TableRow<typeof issuingParties>

export const jobRuns = table({
  name: 'job_runs',
  columns: {
    id: column.text(),
    job: column.text(),
    run_key: column.text(),
    started_at: column.text(),
    finished_at: column.text().nullable(),
    interval_minutes: column.integer(),
    outcome: column.text().nullable(),
    error_text: column.text().nullable(),
    summary: column.text().nullable(),
  },
})

export type JobRunsRow = TableRow<typeof jobRuns>

export const jobStarts = table({
  name: 'job_starts',
  columns: {
    id: column.text(),
    job: column.text(),
    start_key: column.text(),
    requested_by_email: column.text(),
    requested_by_name: column.text(),
    requested_at: column.text(),
    failed_at: column.text().nullable(),
    run_key: column.text().nullable(),
  },
})

export type JobStartsRow = TableRow<typeof jobStarts>

export const numberLedger = table({
  name: 'number_ledger',
  columns: {
    series: column.enum(['correction', 'invoice'] as const),
    year: column.integer(),
    sequence: column.integer(),
  },
  primaryKey: ['series', 'year'],
})

export type NumberLedgerRow = TableRow<typeof numberLedger>

export const payments = table({
  name: 'payments',
  columns: {
    id: column.text(),
    invoice_id: column.text(),
    act_key: column.text().nullable(),
    amount: column.integer(),
    is_confirmed: column.boolean(),
    method: column.enum(['bank', 'card', 'cash', 'offset'] as const),
    paid_on: column.text(),
    position: column.integer(),
  },
})

export type PaymentsRow = TableRow<typeof payments>

export const people = table({
  name: 'people',
  columns: {
    id: column.text(),
    email: column.text(),
    display_name: column.text(),
    first_seen_at: column.text(),
    issuer_label: column.enum(['Vystavil', 'Vystavila'] as const),
    signature_key: column.text().nullable(),
    signature_file_name: column.text().nullable(),
  },
})

export type PeopleRow = TableRow<typeof people>

export const recurrenceItems = table({
  name: 'recurrence_items',
  columns: {
    recurrence_id: column.text(),
    position: column.integer(),
    description: column.text(),
    quantity: column.decimal(15, 6),
    unit: column.text(),
    unit_price: column.integer(),
  },
  primaryKey: ['recurrence_id', 'position'],
})

export type RecurrenceItemsRow = TableRow<typeof recurrenceItems>

export const recurrencePlans = table({
  name: 'recurrence_plans',
  columns: {
    id: column.text(),
    created_at: column.text().nullable(),
    created_by_person_id: column.text().nullable(),
    customer_id: column.text(),
    end_count: column.integer().nullable(),
    end_kind: column.enum(['after-count', 'on-date', 'when-switched-off'] as const),
    end_on: column.text().nullable(),
    ended_at: column.text().nullable(),
    ended_by: column.text().nullable(),
    ended_by_person_id: column.text().nullable(),
    issued: column.integer(),
    last_issued_on: column.text().nullable(),
    name: column.text(),
    order_number: column.text(),
    outcome: column.enum(['draft', 'issued'] as const),
    paused_at: column.text().nullable(),
    paused_by: column.text().nullable(),
    paused_by_person_id: column.text().nullable(),
    period: column.enum(['half-yearly', 'monthly', 'quarterly', 'yearly'] as const),
    starts_on: column.text(),
    updated_at: column.text().nullable(),
    updated_by_person_id: column.text().nullable(),
    waiting_since: column.text().nullable(),
    owes_from: column.text().nullable(),
  },
})

export type RecurrencePlansRow = TableRow<typeof recurrencePlans>

export const sessions = table({
  name: 'sessions',
  columns: {
    id: column.text(),
    email: column.text().nullable(),
    data: column.text(),
    created_at: column.text(),
    expires_at: column.text(),
    last_seen_at: column.text(),
  },
})

export type SessionsRow = TableRow<typeof sessions>

export const settings = table({
  name: 'settings',
  columns: {
    id: column.integer(),
    due_days: column.integer(),
    email_template: column.text(),
    footer: column.text(),
    has_payment_qr: column.boolean(),
    reminder_template: column.text(),
    signing_person_id: column.text().nullable(),
    supplier_account_number: column.text(),
    supplier_city: column.text(),
    supplier_email: column.text(),
    supplier_iban: column.text(),
    supplier_ico: column.text(),
    supplier_name: column.text(),
    supplier_registration: column.text(),
    supplier_street: column.text(),
    supplier_web: column.text(),
    supplier_zip: column.text(),
    units: column.text(),
    vat_note: column.text(),
  },
})

export type SettingsRow = TableRow<typeof settings>

export const settingsChanges = table({
  name: 'settings_changes',
  columns: {
    id: column.text(),
    at: column.text(),
    person_id: column.text(),
    field: column.text(),
    old_value: column.text().nullable(),
    new_value: column.text().nullable(),
  },
})

export type SettingsChangesRow = TableRow<typeof settingsChanges>

export const signatures = table({
  name: 'signatures',
  columns: {
    key: column.text(),
    bytes: column.binary() as ColumnBuilder<Uint8Array>,
    stored_at: column.text(),
  },
  primaryKey: ['key'],
})

export type SignaturesRow = TableRow<typeof signatures>
