/* Written by `pnpm db:types` from the migrations in db/migrations, never by hand. */
import { column, table, type TableRow } from 'remix/data-table'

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

export const associationCalendar = table({
  name: 'association_calendar',
  columns: {
    id: column.integer(),
    calendar_id: column.text(),
    name: column.text(),
    chosen_at: column.text(),
    has_meet: column.boolean(),
  },
})

export type AssociationCalendarRow = TableRow<typeof associationCalendar>

export const calendarEvents = table({
  name: 'calendar_events',
  columns: {
    id: column.text(),
    meeting_key: column.text(),
    slot_id: column.text().nullable(),
    calendar: column.enum(['association', 'organiser'] as const),
    calendar_id: column.text().nullable(),
    event_id: column.text(),
    request_id: column.text(),
    status: column.enum(['pending', 'created'] as const),
    etag: column.text().nullable(),
    starts_at: column.text(),
    ends_at: column.text(),
    has_meet: column.boolean(),
    is_moved: column.boolean(),
    html_link: column.text().nullable(),
    meet_link: column.text().nullable(),
    attempted_at: column.text(),
    created_at: column.text().nullable(),
    deleted_at: column.text().nullable(),
    delete_sent_at: column.text().nullable(),
    delete_failed_at: column.text().nullable(),
    calendar_name: column.text(),
  },
})

export type CalendarEventsRow = TableRow<typeof calendarEvents>

export const eventDetailChanges = table({
  name: 'event_detail_changes',
  columns: {
    id: column.text(),
    calendar_event_id: column.text(),
    title: column.text().nullable(),
    description: column.text().nullable(),
    place: column.text().nullable(),
    sent_at: column.text(),
  },
})

export type EventDetailChangesRow = TableRow<typeof eventDetailChanges>

export const guestLinks = table({
  name: 'guest_links',
  columns: {
    id: column.text(),
    invitee_id: column.text(),
    token_hash: column.text(),
    created_at: column.text(),
    revoked_at: column.text().nullable(),
  },
})

export type GuestLinksRow = TableRow<typeof guestLinks>

export const invitableGroups = table({
  name: 'invitable_groups',
  columns: {
    id: column.text(),
    email: column.text(),
    name: column.text().nullable(),
    added_at: column.text(),
  },
})

export type InvitableGroupsRow = TableRow<typeof invitableGroups>

export const invitedPeople = table({
  name: 'invited_people',
  columns: {
    email: column.text(),
    name: column.text().nullable(),
    kind: column.enum(['domain', 'guest'] as const),
  },
  primaryKey: ['email'],
})

export type InvitedPeopleRow = TableRow<typeof invitedPeople>

export const invitees = table({
  name: 'invitees',
  columns: {
    id: column.text(),
    meeting_key: column.text(),
    email: column.text(),
    via_group: column.text().nullable(),
    voted_at: column.text().nullable(),
    arrived_via: column.enum(['invitation', 'open-link'] as const),
    prompt_dismissed_at: column.text().nullable(),
  },
})

export type InviteesRow = TableRow<typeof invitees>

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

export const limitEvents = table({
  name: 'limit_events',
  columns: {
    id: column.text(),
    kind: column.enum(['link-address', 'link-client', 'open-client'] as const),
    key: column.text(),
    at: column.text(),
  },
})

export type LimitEventsRow = TableRow<typeof limitEvents>

export const meetings = table({
  name: 'meetings',
  columns: {
    key: column.text(),
    organiser_email: column.text(),
    title: column.text(),
    description: column.text(),
    place: column.text(),
    duration_minutes: column.integer(),
    has_meet: column.boolean(),
    are_votes_visible: column.boolean(),
    deadline: column.text(),
    state: column.enum(['voting', 'pick', 'confirmed', 'cancelled', 'past'] as const),
    created_at: column.text(),
    submission_key: column.text(),
    cancelled_at: column.text().nullable(),
    is_abandoned: column.boolean(),
    has_guest_news: column.boolean(),
  },
  primaryKey: ['key'],
})

export type MeetingsRow = TableRow<typeof meetings>

export const notices = table({
  name: 'notices',
  columns: {
    id: column.text(),
    meeting_key: column.text(),
    invitee_id: column.text().nullable(),
    organiser_email: column.text(),
    kind: column.enum([
      'invitation',
      'reminder',
      'link-again',
      'cancellation',
      'dates-changed',
      'vote-confirmation',
      'pick-date',
      'cancellation-warning',
      'date-confirmed',
      'meeting-changed',
      'date-dropped',
    ] as const),
    status: column.enum(['pending', 'sent', 'failed'] as const),
    created_at: column.text(),
    mail_key: column.text(),
    told_starts_at: column.text().nullable(),
    told_ends_at: column.text().nullable(),
    told_place: column.text().nullable(),
  },
})

export type NoticesRow = TableRow<typeof notices>

export const openLinks = table({
  name: 'open_links',
  columns: {
    id: column.text(),
    meeting_key: column.text(),
    key: column.text(),
    created_at: column.text(),
    revoked_at: column.text().nullable(),
  },
})

export type OpenLinksRow = TableRow<typeof openLinks>

export const organiserGroups = table({
  name: 'organiser_groups',
  columns: {
    id: column.text(),
    email: column.text(),
    name: column.text().nullable(),
    added_at: column.text(),
  },
})

export type OrganiserGroupsRow = TableRow<typeof organiserGroups>

export const pendingVotes = table({
  name: 'pending_votes',
  columns: {
    id: column.text(),
    open_link_id: column.text(),
    email: column.text(),
    name: column.text(),
    choices: column.text(),
    token_hash: column.text(),
    created_at: column.text(),
    replaced_at: column.text().nullable(),
    confirmed_at: column.text().nullable(),
  },
})

export type PendingVotesRow = TableRow<typeof pendingVotes>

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

export const slots = table({
  name: 'slots',
  columns: {
    id: column.text(),
    meeting_key: column.text(),
    starts_at: column.text(),
  },
})

export type SlotsRow = TableRow<typeof slots>

export const votes = table({
  name: 'votes',
  columns: {
    invitee_id: column.text(),
    slot_id: column.text(),
    value: column.enum(['yes', 'maybe', 'no'] as const),
  },
  primaryKey: ['invitee_id', 'slot_id'],
})

export type VotesRow = TableRow<typeof votes>
