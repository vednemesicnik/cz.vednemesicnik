/* Written by `pnpm db:types` from the migrations in db/migrations, never by hand. */
import { column, table, type TableRow } from 'remix/data-table'

export const administrators = table({
  name: 'administrators',
  columns: {
    id: column.text(),
    email: column.text(),
    display_name: column.text().nullable(),
    added_by: column.text().nullable(),
    added_at: column.text(),
    removed_at: column.text().nullable(),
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

export const codes = table({
  name: 'codes',
  columns: {
    id: column.text(),
    request_id: column.text(),
    code_hash: column.text(),
    created_at: column.text(),
    sent_at: column.text().nullable(),
    expires_at: column.text(),
    attempts: column.integer(),
    used_at: column.text().nullable(),
    send_failed_at: column.text().nullable(),
  },
})

export type CodesRow = TableRow<typeof codes>

export const donationAccounts = table({
  name: 'donation_accounts',
  columns: {
    id: column.text(),
    request_id: column.text(),
    account: column.text(),
  },
})

export type DonationAccountsRow = TableRow<typeof donationAccounts>

export const donationDetails = table({
  name: 'donation_details',
  columns: {
    id: column.text(),
    request_id: column.text(),
    year: column.integer(),
    donor_type: column.enum(['person', 'sole_trader', 'company'] as const),
    company_name: column.text().nullable(),
    birth_date: column.text().nullable(),
    company_number: column.text().nullable(),
    street: column.text(),
    postal_code: column.text(),
    city: column.text(),
  },
})

export type DonationDetailsRow = TableRow<typeof donationDetails>

export const enrolmentDetails = table({
  name: 'enrolment_details',
  columns: {
    id: column.text(),
    request_id: column.text(),
    phone: column.text(),
    attempted_at: column.text().nullable(),
    outcome: column.enum(['new', 'returned', 'member'] as const).nullable(),
    roster_name: column.text().nullable(),
  },
})

export type EnrolmentDetailsRow = TableRow<typeof enrolmentDetails>

export const enrolmentRoles = table({
  name: 'enrolment_roles',
  columns: {
    id: column.text(),
    request_id: column.text(),
    name: column.text(),
  },
})

export type EnrolmentRolesRow = TableRow<typeof enrolmentRoles>

export const groupChanges = table({
  name: 'group_changes',
  columns: {
    id: column.text(),
    kind: column.text(),
    old_group: column.text().nullable(),
    new_group: column.text().nullable(),
    person_id: column.text(),
    at: column.text(),
  },
})

export type GroupChangesRow = TableRow<typeof groupChanges>

export const kindGroups = table({
  name: 'kind_groups',
  columns: {
    id: column.text(),
    kind: column.text(),
    group_email: column.text(),
  },
})

export type KindGroupsRow = TableRow<typeof kindGroups>

export const limitEvents = table({
  name: 'limit_events',
  columns: {
    id: column.text(),
    kind: column.enum(['form', 'code', 'public_mail'] as const),
    key: column.text(),
    at: column.text(),
  },
})

export type LimitEventsRow = TableRow<typeof limitEvents>

export const membershipAdmissions = table({
  name: 'membership_admissions',
  columns: {
    id: column.text(),
    request_id: column.text(),
    person_id: column.text(),
    decided_on: column.text(),
    started_at: column.text(),
    drive_file_id: column.text(),
    row_mark: column.integer(),
    file_stored_at: column.text().nullable(),
    row_written_at: column.text().nullable(),
    attempted_at: column.text(),
    is_unanswered: column.boolean(),
  },
})

export type MembershipAdmissionsRow = TableRow<typeof membershipAdmissions>

export const membershipDetails = table({
  name: 'membership_details',
  columns: {
    id: column.text(),
    request_id: column.text(),
    birth_date: column.text(),
    address: column.text(),
    phone: column.text().nullable(),
    application_code: column.text(),
    address_verified_at: column.text().nullable(),
  },
})

export type MembershipDetailsRow = TableRow<typeof membershipDetails>

export const membershipScans = table({
  name: 'membership_scans',
  columns: {
    id: column.text(),
    request_id: column.text(),
    type: column.enum(['application/pdf', 'image/jpeg', 'image/png'] as const),
    size: column.integer(),
  },
})

export type MembershipScansRow = TableRow<typeof membershipScans>

export const people = table({
  name: 'people',
  columns: {
    id: column.text(),
    email: column.text(),
    display_name: column.text().nullable(),
    first_seen_at: column.text(),
  },
})

export type PeopleRow = TableRow<typeof people>

export const requestEvents = table({
  name: 'request_events',
  columns: {
    id: column.text(),
    request_id: column.text(),
    kind: column.enum([
      'corrected',
      'done',
      'declined',
      'mail_failed',
      'refused',
      'unconfirmed',
    ] as const),
    mail: column.enum(['notice', 'done', 'declined', 'ended', 'received'] as const).nullable(),
    person_id: column.text().nullable(),
    at: column.text(),
    previous_name: column.text().nullable(),
  },
})

export type RequestEventsRow = TableRow<typeof requestEvents>

export const requestOutcomes = table({
  name: 'request_outcomes',
  columns: {
    token_hash: column.text(),
    contact_email: column.text(),
    outcome: column.enum(['sent', 'waiting'] as const),
    since: column.text(),
    source: column.text().nullable(),
    created_at: column.text(),
    donation_year: column.integer().nullable(),
    application_code: column.text().nullable(),
  },
  primaryKey: ['token_hash'],
})

export type RequestOutcomesRow = TableRow<typeof requestOutcomes>

export const requests = table({
  name: 'requests',
  columns: {
    id: column.text(),
    kind: column.text(),
    scope: column.text(),
    first_name: column.text().nullable(),
    last_name: column.text().nullable(),
    contact_email: column.text(),
    account_role: column.enum(['member', 'editor_in_chief'] as const).nullable(),
    message: column.text().nullable(),
    source: column.text().nullable(),
    form_token_hash: column.text().nullable(),
    proposed_address: column.text().nullable(),
    created_at: column.text(),
    verified_at: column.text().nullable(),
    done_at: column.text().nullable(),
    created_address: column.text().nullable(),
    declined_at: column.text().nullable(),
    decline_reason: column.text().nullable(),
    decided_by: column.text().nullable(),
    decision_mailed_at: column.text().nullable(),
    form_key_hash: column.text().nullable(),
  },
})

export type RequestsRow = TableRow<typeof requests>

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
