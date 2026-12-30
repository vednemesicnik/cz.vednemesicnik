/* Written by `pnpm db:types` from the migrations in db/migrations, never by hand. */
import { column, table, type TableRow } from 'remix/data-table'

export const accessAccounts = table({
  name: 'access_accounts',
  columns: {
    id: column.text(),
    email: column.text(),
    display_name: column.text().nullable(),
    is_admin: column.boolean(),
    added_at: column.text(),
  },
})

export type AccessAccountsRow = TableRow<typeof accessAccounts>

export const accessGroups = table({
  name: 'access_groups',
  columns: {
    id: column.text(),
    email: column.text(),
    added_at: column.text(),
    name: column.text().nullable(),
  },
})

export type AccessGroupsRow = TableRow<typeof accessGroups>

export const activityNotices = table({
  name: 'activity_notices',
  columns: {
    id: column.text(),
    round_id: column.text(),
    step: column.enum([
      'question',
      'first-reminder',
      'second-reminder',
      'final-warning',
      'drop',
    ] as const),
    email: column.text(),
    written_at: column.text(),
    sent_at: column.text().nullable(),
  },
})

export type ActivityNoticesRow = TableRow<typeof activityNotices>

export const activityRounds = table({
  name: 'activity_rounds',
  columns: {
    id: column.text(),
    person_id: column.text(),
    begins_on: column.text(),
    contributions_since: column.text(),
    asked_on: column.text().nullable(),
    ended_at: column.text().nullable(),
    outcome: column
      .enum(['confirmed', 'active', 'left', 'dropped', 'returned'] as const)
      .nullable(),
  },
})

export type ActivityRoundsRow = TableRow<typeof activityRounds>

export const articleAuthors = table({
  name: 'article_authors',
  columns: {
    article_id: column.text(),
    position: column.integer(),
    name: column.text(),
    email: column.text(),
    welcome_sent_at: column.text().nullable(),
    welcome_failed_at: column.text().nullable(),
  },
  primaryKey: ['article_id', 'position'],
})

export type ArticleAuthorsRow = TableRow<typeof articleAuthors>

export const articleClauses = table({
  name: 'article_clauses',
  columns: {
    id: column.text(),
    final_version_id: column.text(),
    article_id: column.text(),
    position: column.integer(),
    author_name: column.text(),
    author_email: column.text(),
    signature: column.text(),
    state: column.enum(['pending', 'sent', 'failed'] as const),
    clause_key: column.text(),
    first_claimed_at: column.text().nullable(),
    sent_at: column.text().nullable(),
    error: column.text().nullable(),
    reply_thread_id: column.text().nullable(),
    reply_message_id: column.text().nullable(),
    reply_received_at: column.text().nullable(),
    reply_text: column.text().nullable(),
    is_exact_consent: column.boolean(),
    checked_at: column.text().nullable(),
    consent_verified_at: column.text().nullable(),
    consent_verified_by_email: column.text().nullable(),
    consent_verified_by_name: column.text().nullable(),
    approved_at: column.text().nullable(),
    consent_file_id: column.text().nullable(),
    archive_failed_at: column.text().nullable(),
    archive_error: column.text().nullable(),
    send_attempt: column.integer(),
    replaces_clause_id: column.text().nullable(),
    answered_message_id: column.text().nullable(),
    answered_at: column.text().nullable(),
  },
})

export type ArticleClausesRow = TableRow<typeof articleClauses>

export const articles = table({
  name: 'articles',
  columns: {
    id: column.text(),
    issue_id: column.text(),
    link_id: column.text(),
    form_key: column.text(),
    name: column.text(),
    started_at: column.text(),
    folder_id: column.text().nullable(),
    doc_id: column.text().nullable(),
    meta_file_id: column.text().nullable(),
    created_at: column.text().nullable(),
    cleanup_at: column.text().nullable(),
    artworks_folder_id: column.text().nullable(),
    licences_folder_id: column.text().nullable(),
    folder_missing_at: column.text().nullable(),
    artworks_folder_missing_at: column.text().nullable(),
    licences_folder_missing_at: column.text().nullable(),
    proofread_at: column.text().nullable(),
    proofread_by_email: column.text().nullable(),
    proofread_by_name: column.text().nullable(),
    handed_over_at: column.text().nullable(),
    handed_over_by_email: column.text().nullable(),
    handed_over_by_name: column.text().nullable(),
    handover_cancelled_at: column.text().nullable(),
    handover_announced_at: column.text().nullable(),
    proofreading_cancelled_at: column.text().nullable(),
    removed_at: column.text().nullable(),
  },
})

export type ArticlesRow = TableRow<typeof articles>

export const artworkBatches = table({
  name: 'artwork_batches',
  columns: {
    id: column.text(),
    issue_id: column.text(),
    article_id: column.text().nullable(),
    group_id: column.text().nullable(),
    link_id: column.text(),
    form_key: column.text(),
    provider_name: column.text(),
    provider_email: column.text(),
    tag: column.text(),
    started_at: column.text(),
    created_at: column.text().nullable(),
    cleanup_at: column.text().nullable(),
    mail_sent_at: column.text().nullable(),
    mail_failed_at: column.text().nullable(),
    mail_refused_at: column.text().nullable(),
    discarded_at: column.text().nullable(),
    reply_thread_id: column.text().nullable(),
    reply_message_id: column.text().nullable(),
    reply_received_at: column.text().nullable(),
    reply_text: column.text().nullable(),
    is_exact_consent: column.boolean(),
    checked_at: column.text().nullable(),
    consent_verified_at: column.text().nullable(),
    consent_verified_by_email: column.text().nullable(),
    consent_verified_by_name: column.text().nullable(),
    approved_at: column.text().nullable(),
    consent_file_id: column.text().nullable(),
    archive_failed_at: column.text().nullable(),
    archive_error: column.text().nullable(),
    answered_message_id: column.text().nullable(),
    answered_at: column.text().nullable(),
    sent_holder_name: column.text().nullable(),
  },
})

export type ArtworkBatchesRow = TableRow<typeof artworkBatches>

export const artworkGroups = table({
  name: 'artwork_groups',
  columns: {
    id: column.text(),
    issue_id: column.text(),
    form_key: column.text(),
    name: column.text(),
    name_key: column.text(),
    note: column.text(),
    started_at: column.text(),
    started_by_email: column.text(),
    started_by_name: column.text(),
    folder_id: column.text().nullable(),
    artworks_folder_id: column.text().nullable(),
    licences_folder_id: column.text().nullable(),
    meta_file_id: column.text().nullable(),
    created_at: column.text().nullable(),
    cleanup_at: column.text().nullable(),
    folder_missing_at: column.text().nullable(),
    artworks_folder_missing_at: column.text().nullable(),
    licences_folder_missing_at: column.text().nullable(),
    removed_at: column.text().nullable(),
  },
})

export type ArtworkGroupsRow = TableRow<typeof artworkGroups>

export const artworks = table({
  name: 'artworks',
  columns: {
    id: column.text(),
    link_id: column.text(),
    article_id: column.text().nullable(),
    group_id: column.text().nullable(),
    form_key: column.text(),
    upload_key: column.text(),
    drive_file_id: column.text(),
    original_name: column.text(),
    stored_name: column.text(),
    mime_type: column.text(),
    size: column.integer(),
    is_readable: column.boolean(),
    uploaded_at: column.text(),
    removed_at: column.text().nullable(),
    batch_id: column.text().nullable(),
    position: column.integer().nullable(),
    author: column.text().nullable(),
    source: column.text().nullable(),
    licence_doc_id: column.text().nullable(),
    licence_file_id: column.text().nullable(),
    licence_hash: column.text().nullable(),
  },
})

export type ArtworksRow = TableRow<typeof artworks>

export const commentDigests = table({
  name: 'comment_digests',
  columns: {
    article_id: column.text(),
    reported_until: column.text().nullable(),
    suggestion_hashes: column.text(),
  },
  primaryKey: ['article_id'],
})

export type CommentDigestsRow = TableRow<typeof commentDigests>

export const consentAnswers = table({
  name: 'consent_answers',
  columns: {
    id: column.text(),
    batch_id: column.text().nullable(),
    clause_id: column.text().nullable(),
    in_reply_to_message_id: column.text(),
    reply_received_at: column.text(),
    reply_text: column.text(),
    text: column.text(),
    signature_name: column.text().nullable(),
    editor_email: column.text(),
    editor_name: column.text(),
    idempotency_key: column.text(),
    started_at: column.text(),
    sent_at: column.text().nullable(),
    failed_at: column.text().nullable(),
    refused_at: column.text().nullable(),
  },
})

export type ConsentAnswersRow = TableRow<typeof consentAnswers>

export const driveAccount = table({
  name: 'drive_account',
  columns: {
    id: column.integer(),
    email: column.text(),
    refresh_token: column.text(),
    connected_at: column.text(),
    connected_by: column.text(),
    disconnected_at: column.text().nullable(),
  },
})

export type DriveAccountRow = TableRow<typeof driveAccount>

export const finalVersions = table({
  name: 'final_versions',
  columns: {
    id: column.text(),
    article_id: column.text(),
    marked_at: column.text(),
    marked_by_email: column.text(),
    marked_by_name: column.text().nullable(),
    pdf_file_id: column.text(),
    pdf_hash: column.text(),
    attempt_key: column.text(),
    cancelled_at: column.text().nullable(),
    replaced_at: column.text().nullable(),
    replaces_version_id: column.text().nullable(),
    doc_modified_at: column.text().nullable(),
    doc_checked_at: column.text().nullable(),
    doc_revised_at: column.text().nullable(),
    doc_content_hash: column.text().nullable(),
  },
})

export type FinalVersionsRow = TableRow<typeof finalVersions>

export const issues = table({
  name: 'issues',
  columns: {
    id: column.text(),
    name: column.text(),
    name_key: column.text(),
    started_at: column.text(),
    started_by_email: column.text(),
    started_by_name: column.text(),
    folder_id: column.text().nullable(),
    articles_folder_id: column.text().nullable(),
    print_folder_id: column.text().nullable(),
    completed_at: column.text().nullable(),
    closed_at: column.text().nullable(),
    evidence_spreadsheet_id: column.text().nullable(),
    groups_folder_id: column.text().nullable(),
    folder_missing_at: column.text().nullable(),
    articles_folder_missing_at: column.text().nullable(),
    removed_at: column.text().nullable(),
  },
})

export type IssuesRow = TableRow<typeof issues>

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
    measurement: column.text().nullable(),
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

export const links = table({
  name: 'links',
  columns: {
    id: column.text(),
    key: column.text(),
    kind: column.enum(['article', 'artworks'] as const),
    issue_id: column.text(),
    article_id: column.text().nullable(),
    group_id: column.text().nullable(),
    created_at: column.text(),
    revoked_at: column.text().nullable(),
  },
})

export type LinksRow = TableRow<typeof links>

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

export const printArticles = table({
  name: 'print_articles',
  columns: {
    article_id: column.text(),
    issue_id: column.text(),
    folder_id: column.text(),
    text_file_id: column.text().nullable(),
    text_final_version_id: column.text().nullable(),
    is_text_changed: column.boolean(),
    last_image_number: column.integer(),
  },
  primaryKey: ['article_id'],
})

export type PrintArticlesRow = TableRow<typeof printArticles>

export const printArtworks = table({
  name: 'print_artworks',
  columns: {
    artwork_id: column.text(),
    article_id: column.text(),
    copy_file_id: column.text(),
    name: column.text(),
  },
  primaryKey: ['artwork_id'],
})

export type PrintArtworksRow = TableRow<typeof printArtworks>

export const printGroupArtworks = table({
  name: 'print_group_artworks',
  columns: {
    artwork_id: column.text(),
    group_id: column.text(),
    copy_file_id: column.text(),
    name: column.text(),
  },
  primaryKey: ['artwork_id'],
})

export type PrintGroupArtworksRow = TableRow<typeof printGroupArtworks>

export const printGroups = table({
  name: 'print_groups',
  columns: {
    group_id: column.text(),
    issue_id: column.text(),
    folder_id: column.text(),
    last_image_number: column.integer(),
  },
  primaryKey: ['group_id'],
})

export type PrintGroupsRow = TableRow<typeof printGroups>

export const printHandoffs = table({
  name: 'print_handoffs',
  columns: {
    issue_id: column.text(),
    sheet_id: column.text().nullable(),
    filled_at: column.text().nullable(),
  },
  primaryKey: ['issue_id'],
})

export type PrintHandoffsRow = TableRow<typeof printHandoffs>

export const proofreaders = table({
  name: 'proofreaders',
  columns: {
    id: column.integer(),
    email: column.text(),
    changed_at: column.text(),
    changed_by_email: column.text(),
  },
})

export type ProofreadersRow = TableRow<typeof proofreaders>

export const publicMailLog = table({
  name: 'public_mail_log',
  columns: {
    id: column.text(),
    kind: column.enum(['welcome', 'consent'] as const),
    sent_at: column.text(),
  },
})

export type PublicMailLogRow = TableRow<typeof publicMailLog>

export const recordMarks = table({
  name: 'record_marks',
  columns: {
    kind: column.enum(['registry', 'evidence'] as const),
    issue_id: column.text(),
    generation: column.integer(),
    attempts: column.integer(),
    retry_at: column.text().nullable(),
    last_error: column.text().nullable(),
  },
  primaryKey: ['kind', 'issue_id'],
})

export type RecordMarksRow = TableRow<typeof recordMarks>

export const recordRewrites = table({
  name: 'record_rewrites',
  columns: {
    id: column.integer(),
    last_full_at: column.text().nullable(),
  },
})

export type RecordRewritesRow = TableRow<typeof recordRewrites>

export const rosterDismissals = table({
  name: 'roster_dismissals',
  columns: {
    id: column.text(),
    email: column.text(),
    contribution: column.enum(['article', 'artworks'] as const),
    reason: column.enum(['dismissal', 'erasure'] as const),
    dismissed_at: column.text(),
  },
})

export type RosterDismissalsRow = TableRow<typeof rosterDismissals>

export const rosterEmails = table({
  name: 'roster_emails',
  columns: {
    person_id: column.text(),
    position: column.integer(),
    email: column.text(),
  },
  primaryKey: ['person_id', 'position'],
})

export type RosterEmailsRow = TableRow<typeof rosterEmails>

export const rosterEnrolmentRoles = table({
  name: 'roster_enrolment_roles',
  columns: {
    enrolment_id: column.text(),
    role_id: column.text(),
  },
  primaryKey: ['enrolment_id', 'role_id'],
})

export type RosterEnrolmentRolesRow = TableRow<typeof rosterEnrolmentRoles>

export const rosterEnrolments = table({
  name: 'roster_enrolments',
  columns: {
    id: column.text(),
    request_id: column.text(),
    person_id: column.text().nullable(),
    outcome: column.enum(['new', 'returned', 'member'] as const),
    accepted_at: column.text(),
  },
})

export type RosterEnrolmentsRow = TableRow<typeof rosterEnrolments>

export const rosterPeople = table({
  name: 'roster_people',
  columns: {
    id: column.text(),
    name: column.text(),
    is_in_newsroom: column.boolean(),
    joined_on: column.text().nullable(),
    left_on: column.text().nullable(),
    changed_at: column.text(),
    changed_by_email: column.text().nullable(),
    changed_by_name: column.text().nullable(),
    came_on: column.text().nullable(),
  },
})

export type RosterPeopleRow = TableRow<typeof rosterPeople>

export const rosterPersonRoles = table({
  name: 'roster_person_roles',
  columns: {
    person_id: column.text(),
    role_id: column.text(),
  },
  primaryKey: ['person_id', 'role_id'],
})

export type RosterPersonRolesRow = TableRow<typeof rosterPersonRoles>

export const rosterRemovals = table({
  name: 'roster_removals',
  columns: {
    id: column.text(),
    removed_at: column.text(),
  },
})

export type RosterRemovalsRow = TableRow<typeof rosterRemovals>

export const rosterRoles = table({
  name: 'roster_roles',
  columns: {
    id: column.text(),
    name: column.text(),
    web_label: column.text(),
    position: column.integer(),
    is_preselected_for_articles: column.boolean(),
  },
})

export type RosterRolesRow = TableRow<typeof rosterRoles>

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
