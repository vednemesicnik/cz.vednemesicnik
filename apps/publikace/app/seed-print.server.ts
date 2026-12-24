import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { createGroupStore } from './data/artwork-groups.server.ts'
import { createPrintHandoffStore } from './data/print-handoff.server.ts'
import { articleClauses, articles, artworkBatches, finalVersions } from './data/schema.generated.ts'
import { groupNameKey } from './domain/artwork-group.ts'
import type { Link } from './domain/link.ts'
import { COPY_PROPERTY } from './domain/print-handoff.ts'
import { stamp } from './domain/time.ts'
import type { FakeFile } from './drive/fake-drive.server.ts'
import { createPrintDrive } from './drive/print-drive.server.ts'
import { createPrintHandoff } from './jobs/print-handoff.server.ts'
import { docContentHash } from './seed-approval.server.ts'
import { SEEDED_AT, seedIssue, type TestApp } from './test-app.server.ts'

/**
 * What the tests of the print handoff start from: an issue with its print folder on the fake Drive,
 * approved texts and artworks written straight into the tables, as the flows that make them are
 * tested elsewhere, and a run of the job over them.
 */

export const MARKED_AT = Temporal.Instant.from('2026-11-20T09:00:00Z')

/**
 * A final version of the article with one clause, approved or not; `replacedAt` for one a newer
 * marking replaced. It keeps what the Doc holds now to compare with, as a marking does.
 */
export async function seedVersion(
  app: TestApp,
  articleId: string,
  options: {
    approvedAt?: Temporal.Instant
    isApproved: boolean
    markedAt?: Temporal.Instant
    replacedAt?: Temporal.Instant
  },
): Promise<string> {
  let versionId = newRowId()
  let docId = (await app.database.find(articles, articleId))?.doc_id ?? null
  if (docId === null) throw new Error('The article has no Doc.')
  await app.database.create(finalVersions, {
    article_id: articleId,
    attempt_key: `a-${versionId}`,
    doc_content_hash: await docContentHash(app, docId),
    id: versionId,
    marked_at: stamp(options.markedAt ?? MARKED_AT),
    marked_by_email: 'lenka.svobodova@vednemesicnik.test',
    pdf_file_id: `pdf-${versionId}`,
    pdf_hash: `h-${versionId}`,
    replaced_at: options.replacedAt === undefined ? null : stamp(options.replacedAt),
  })
  let approvedAt = options.isApproved
    ? stamp(options.approvedAt ?? MARKED_AT.add({ hours: 2 }))
    : null
  await app.database.create(articleClauses, {
    approved_at: approvedAt,
    article_id: articleId,
    author_email: 'tereza.vlkova@external.test',
    author_name: 'Tereza Vlková',
    claim_key: 'run-0',
    clause_key: `clause-${versionId}`,
    consent_file_id: approvedAt === null ? null : `c-${versionId}`,
    final_version_id: versionId,
    first_claimed_at: approvedAt,
    id: newRowId(),
    is_exact_consent: true,
    position: 1,
    reply_message_id: `m-${versionId}`,
    reply_received_at: approvedAt,
    reply_text: 'Souhlasím',
    sent_at: approvedAt,
    signature: 'Tereza Vlková',
    state: 'sent',
  })
  return versionId
}

/** A newer version every author agreed to, in place of the one before it. */
export async function replaceVersion(
  app: TestApp,
  articleId: string,
  { markedAt, versionId }: { markedAt: Temporal.Instant; versionId: string },
): Promise<string> {
  await app.database.update(finalVersions, versionId, { replaced_at: stamp(markedAt) })
  return seedVersion(app, articleId, { isApproved: true, markedAt })
}

export async function approveBatch(app: TestApp, batchId: string): Promise<void> {
  await app.database.update(artworkBatches, batchId, {
    approved_at: stamp(MARKED_AT),
    consent_file_id: 'c-batch',
  })
}

export async function withdrawBatch(app: TestApp, batchId: string): Promise<void> {
  await app.database.update(artworkBatches, batchId, { approved_at: null, consent_file_id: null })
}

/** An issue whose print folder stands on the fake Drive. */
export async function seedPrintIssue(
  app: TestApp,
  name = 'VDM_2026_6',
): Promise<{ issueId: string; printFolderId: string }> {
  let issueId = await seedIssue(app, name)
  let printFolderId = `f-${name}-print`
  app.drive.seedFolder(printFolderId, '_Podklady_pro_tisk', `f-${name}`)
  return { issueId, printFolderId }
}

/** A created artwork group of the issue, for `seedBatch`. */
export async function seedGroup(
  app: TestApp,
  issueId: string,
  { name, note }: { name: string; note: string },
): Promise<{ articleId: null; groupId: string; link: Link }> {
  let groups = createGroupStore(app.database)
  let started = await groups.startAttempt({
    at: SEEDED_AT,
    formKey: newKey(),
    issueId,
    name,
    nameKey: groupNameKey(name),
    note,
    startedBy: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
  })
  if (typeof started === 'string') throw new Error('The group was not seeded.')
  let { id } = started.attempt
  for (let kind of ['folder', 'artworks-folder', 'licences-folder', 'meta'] as const) {
    await groups.setDriveId(id, kind, `${kind}-${id}`)
  }
  await groups.commit(id, SEEDED_AT)
  let link = (await groups.listByIssue(issueId)).find((group) => group.id === id)?.link ?? null
  if (link === null) throw new Error('The group has no link.')
  return { articleId: null, groupId: id, link }
}

export type HandoffRun = {
  /** What the job's run says of itself. */
  error: string | null
  /** The calls of Drive and Sheets it made, as `METHOD path`. */
  calls: string[]
}

/** One run of the job on the fake Drive, started at `at` with its clock where `now` puts it. */
export async function runHandoff(
  app: TestApp,
  {
    at = Temporal.Now.instant(),
    fetch = app.drive.fetch,
    now = () => at,
  }: {
    at?: Temporal.Instant
    fetch?: typeof globalThis.fetch
    now?: () => Temporal.Instant
  } = {},
): Promise<HandoffRun> {
  let before = app.drive.calls.length
  let run = createPrintHandoff({
    handoffs: createPrintHandoffStore(app.database),
    now,
    printDrive: (accessToken, signal) => createPrintDrive({ accessToken, fetch, signal }),
    token: async () => ({
      accessToken: 'test-access-token',
      expiresAt: at.add({ hours: 1 }),
      ok: true,
    }),
  })
  let { error } = await run(at)
  return { calls: app.drive.calls.slice(before), error }
}

/** The files outside the bin with this tag. More than one is a second copy. */
export function tagged(app: TestApp, tag: string): FakeFile[] {
  return app.drive
    .files()
    .filter((file) => !file.isTrashed && file.appProperties[COPY_PROPERTY] === tag)
}

/** What a folder of the print folder holds outside the bin, by its tag, in the order it came. */
export function printed(app: TestApp, folderTag: string): FakeFile[] {
  let [folder, ...others] = tagged(app, folderTag)
  if (others.length > 0) throw new Error('The folder is there twice.')
  return app.drive.files().filter((file) => !file.isTrashed && file.parentId === folder?.id)
}

/** The rows of the issue's _Podklady_ sheet under its header. */
export function sheetRows(app: TestApp, issueId: string): (boolean | number | string)[][] {
  let [sheet] = tagged(app, `sheet_${issueId}`)
  return app.drive.spreadsheet(sheet?.id ?? '')?.lists[0]?.cells.slice(1) ?? []
}
