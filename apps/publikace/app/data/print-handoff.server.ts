import type { Database } from 'remix/data-table'
import { and, eq, inList, isNull, notNull, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  articleFolderTag,
  artworkCopyTag,
  groupFolderTag,
  ISSUES_PER_RUN,
  type PrintSummary,
  SCRIPT_HOLD_MINUTES,
  textCopyTag,
} from '../domain/print-handoff.ts'
import { stamp } from '../domain/time.ts'
import { ALL_CLAUSES_APPROVED_F } from './articles.server.ts'
import {
  articles,
  artworkGroups,
  artworks,
  type ArtworksRow,
  finalVersions,
  printArticles,
  printArtworks,
  printGroupArtworks,
  printGroups,
  printHandoffs,
} from './schema.generated.ts'

/**
 * The print folders of the issues made in the app (cz.vednemesicnik.publikace#110): what each one should hold, and what
 * the job last left there.
 */

/** What an article's folder inside the print folder holds, as the last run left it. */
export type ArticleCopy = {
  artworks: { artworkId: string; fileId: string; name: string }[]
  folderId: string
  isTextChanged: boolean
  lastImageNumber: number
  textFileId: string | null
  textFinalVersionId: string | null
}

/**
 * One article as the job takes it: what belongs in the folder and what is there. One with nothing to
 * copy comes too, so that the job can bin what is no longer wanted.
 */
export type WantedArticle = {
  articleId: string
  artworks: {
    artworkId: string
    author: string
    copyTag: string
    fileId: string
    source: string
    storedName: string
  }[]
  copy: ArticleCopy | null
  docId: string
  folderTag: string
  name: string
  /**
   * The newest final version every author agreed to, the last one at `approvedAt`. `revisedAfter` is the moment an edit of the
   * Doc stops being in it and `contentHash` what the Doc is compared with, `isKnownRevised` says the
   * issue detail or an earlier run found such an edit already, and `isStanding` is false once a newer version was marked.
   * In each case the job keeps the copy it has and says in the _Podklady_ sheet that a new approval is
   * awaited.
   */
  text: {
    approvedAt: Temporal.Instant
    contentHash: string | null
    copyTag: string
    finalVersionId: string
    isKnownRevised: boolean
    isStanding: boolean
    revisedAfter: Temporal.Instant
  } | null
  /** The tags of its own artworks that have no consent: a copy with one does not belong there. */
  withdrawnTags: string[]
}

/** What an artwork group's folder inside the print folder holds, as the last run left it (cz.vednemesicnik.publikace#133). */
export type GroupCopy = {
  artworks: { artworkId: string; fileId: string; name: string }[]
  folderId: string
  lastImageNumber: number
}

/**
 * One artwork group as the job takes it (cz.vednemesicnik.publikace#133): its artworks with consent, and its note for the
 * designer, which goes to the _Podklady_ sheet.
 */
export type WantedGroup = {
  artworks: WantedArticle['artworks']
  copy: GroupCopy | null
  folderTag: string
  groupId: string
  name: string
  note: string
  withdrawnTags: WantedArticle['withdrawnTags']
}

export type WantedIssue = {
  articles: WantedArticle[]
  /** The start of the last run that got through the whole issue. */
  filledAt: Temporal.Instant | null
  groups: WantedGroup[]
  issueId: string
  printFolderId: string
  sheetId: string | null
}

/**
 * What a run did with one issue. An article or a group left out was not reached, or failed, and stays
 * as it was.
 */
export type IssueReport = {
  articles: { articleId: string; copy: ArticleCopy | null }[]
  groups: { copy: GroupCopy | null; groupId: string }[]
  isComplete: boolean
  issueId: string
  /**
   * The edits the run found by comparing a Doc with its approved version. Each goes on the marking, as
   * one the issue detail finds does, so that the article is _Upraveno po schválení_ there too.
   */
  revisions: { at: Temporal.Instant; finalVersionId: string }[]
  sheetId: string | null
}

export type PrintHandoffStore = {
  /**
   * What the folder of every open, complete issue with a print folder should hold beside what it
   * holds, `ISSUES_PER_RUN` at most, those gone through longest ago first. An issue a run of the
   * script took less than `SCRIPT_HOLD_MINUTES` ago is left out.
   */
  listOpen(at: Temporal.Instant): Promise<WantedIssue[]>
  /**
   * Keeps what a run started at `startedAt` did with an issue. A complete pass moves the issue's
   * last full run to that moment.
   */
  record(report: IssueReport, startedAt: Temporal.Instant): Promise<void>
  /** What the issue's folder holds, once a run got through the whole issue (`12t`). */
  summaryOf(issueId: string): Promise<PrintSummary | null>
}

/** The list as the one parameter `json_each` reads in the queries that stay in SQL. */
function idsJson(ids: readonly string[]): string {
  return JSON.stringify(ids)
}

async function copiesOf(
  transaction: Database,
  issueIds: readonly string[],
): Promise<Map<string, ArticleCopy>> {
  let articleRows = await transaction.findMany(printArticles, {
    where: inList(printArticles.issue_id, issueIds),
  })
  let artworkRows = await transaction
    .query(printArtworks)
    .join(printArticles, eq(printArticles.article_id, printArtworks.article_id))
    .where(inList(printArticles.issue_id, issueIds))
    .orderBy(printArtworks.name)
    .select({
      articleId: printArtworks.article_id,
      artworkId: printArtworks.artwork_id,
      fileId: printArtworks.copy_file_id,
      name: printArtworks.name,
    })
    .all()
  let copies = new Map<string, ArticleCopy>()
  for (let row of articleRows) {
    copies.set(row.article_id, {
      artworks: [],
      folderId: row.folder_id,
      isTextChanged: row.is_text_changed,
      lastImageNumber: row.last_image_number,
      textFileId: row.text_file_id,
      textFinalVersionId: row.text_final_version_id,
    })
  }
  for (let { articleId, ...artwork } of artworkRows) {
    copies.get(articleId)?.artworks.push(artwork)
  }
  return copies
}

/**
 * The newest final version of each article that every author agreed to, standing or replaced by
 * a newer one, never a cancelled one.
 */
async function approvedTexts(
  transaction: Database,
  issueIds: readonly string[],
): Promise<Map<string, NonNullable<WantedArticle['text']>>> {
  /* In SQL, because the builder has neither `EXISTS` nor `rowid`. */
  let result = await transaction.exec(
    sql`SELECT f.*, (SELECT max(c.approved_at) FROM article_clauses c
                     WHERE c.final_version_id = f.id) AS approved_at
        FROM final_versions f JOIN articles a ON a.id = f.article_id
        WHERE a.issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND f.cancelled_at IS NULL AND ${ALL_CLAUSES_APPROVED_F}
        ORDER BY f.marked_at DESC, f.rowid DESC`,
  )
  let texts = new Map<string, NonNullable<WantedArticle['text']>>()
  let approvals = (result.rows ?? []).map((row) => readRow('approved_texts', row))
  for (let [index, row] of readTableRows(finalVersions, result).entries()) {
    let approvedAt = approvals[index]?.stamp('approved_at')
    if (approvedAt === undefined || texts.has(row.article_id)) continue
    texts.set(row.article_id, {
      approvedAt,
      contentHash: row.doc_content_hash,
      copyTag: textCopyTag(row.article_id, row.id),
      finalVersionId: row.id,
      isKnownRevised: row.doc_revised_at !== null,
      isStanding: row.replaced_at === null,
      revisedAfter: Temporal.Instant.from(row.doc_modified_at ?? row.marked_at),
    })
  }
  return texts
}

/** An artwork `a` of the batch `b` whose conversation is in `Licence` (`01b` _Schváleno_). */
const CONSENTED_A = sql`(b.created_at IS NOT NULL AND b.discarded_at IS NULL
  AND b.approved_at IS NOT NULL AND a.removed_at IS NULL)`

type HolderArtworks = Pick<WantedArticle, 'artworks' | 'withdrawnTags'>

/** What each article and each artwork group has, keyed `article:<id>` and `group:<id>`. */
async function artworksByHolder(
  transaction: Database,
  issueIds: readonly string[],
): Promise<Map<string, HolderArtworks>> {
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let consented = await transaction.exec(
    sql`SELECT a.* FROM artworks a JOIN artwork_batches b ON b.id = a.batch_id
        WHERE b.issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)})) AND ${CONSENTED_A}
        ORDER BY b.created_at, b.rowid, a.position, a.rowid`,
  )
  let withdrawn = await transaction.exec(
    sql`SELECT a.* FROM artworks a JOIN artwork_batches b ON b.id = a.batch_id
        WHERE b.issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND NOT ${CONSENTED_A}`,
  )
  let byHolder = new Map<string, HolderArtworks>()
  function holderOf(row: ArtworksRow): HolderArtworks {
    let key = row.group_id === null ? `article:${row.article_id}` : `group:${row.group_id}`
    let holder = byHolder.get(key) ?? { artworks: [], withdrawnTags: [] }
    byHolder.set(key, holder)
    return holder
  }
  for (let row of readTableRows(artworks, withdrawn)) {
    holderOf(row).withdrawnTags.push(artworkCopyTag(row.id))
  }
  for (let row of readTableRows(artworks, consented)) {
    holderOf(row).artworks.push({
      artworkId: row.id,
      author: row.author ?? '',
      copyTag: artworkCopyTag(row.id),
      fileId: row.drive_file_id,
      source: row.source ?? '',
      storedName: row.stored_name,
    })
  }
  return byHolder
}

async function groupCopiesOf(
  transaction: Database,
  issueIds: readonly string[],
): Promise<Map<string, GroupCopy>> {
  let groupRows = await transaction.findMany(printGroups, {
    where: inList(printGroups.issue_id, issueIds),
  })
  let artworkRows = await transaction
    .query(printGroupArtworks)
    .join(printGroups, eq(printGroups.group_id, printGroupArtworks.group_id))
    .where(inList(printGroups.issue_id, issueIds))
    .orderBy(printGroupArtworks.name)
    .select({
      artworkId: printGroupArtworks.artwork_id,
      fileId: printGroupArtworks.copy_file_id,
      groupId: printGroupArtworks.group_id,
      name: printGroupArtworks.name,
    })
    .all()
  let copies = new Map<string, GroupCopy>()
  for (let row of groupRows) {
    copies.set(row.group_id, {
      artworks: [],
      folderId: row.folder_id,
      lastImageNumber: row.last_image_number,
    })
  }
  for (let { groupId, ...artwork } of artworkRows) {
    copies.get(groupId)?.artworks.push(artwork)
  }
  return copies
}

/**
 * The copies of the artworks `ownIds` names, in the list's order: another holder's are
 * left out, and a duplicate keeps its first entry.
 */
function ownCopies(copies: GroupCopy['artworks'], ownIds: ReadonlySet<string>) {
  let first = new Map<string, GroupCopy['artworks'][number]>()
  for (let copy of copies) {
    if (ownIds.has(copy.artworkId) && !first.has(copy.artworkId)) first.set(copy.artworkId, copy)
  }
  return [...first.values()]
}

/** A group's copy; a group removed while the run went on is ignored, and so is another issue's. */
async function recordGroup(
  transaction: Database,
  issueId: string,
  group: IssueReport['groups'][number],
): Promise<void> {
  let { copy, groupId } = group
  let found = await transaction.findOne(artworkGroups, {
    where: and(
      eq(artworkGroups.id, groupId),
      eq(artworkGroups.issue_id, issueId),
      notNull(artworkGroups.created_at),
      isNull(artworkGroups.removed_at),
    ),
  })
  if (found === null) return
  if (copy === null) {
    await transaction.delete(printGroups, { group_id: groupId })
    return
  }
  let stored = await transaction.find(printGroups, { group_id: groupId })
  await transaction.query(printGroups).upsert({
    folder_id: copy.folderId,
    group_id: groupId,
    issue_id: issueId,
    last_image_number: Math.max(copy.lastImageNumber, stored?.last_image_number ?? 0),
  })
  await transaction.deleteMany(printGroupArtworks, { where: { group_id: groupId } })
  let own = await transaction.findMany(artworks, { where: { group_id: groupId } })
  await transaction.createMany(
    printGroupArtworks,
    ownCopies(copy.artworks, new Set(own.map((artwork) => artwork.id))).map((artwork) => ({
      artwork_id: artwork.artworkId,
      copy_file_id: artwork.fileId,
      group_id: groupId,
      name: artwork.name,
    })),
  )
}

/** An edit goes on the version while it stands. One the issue detail found meanwhile is kept. */
async function recordRevision(
  transaction: Database,
  { at, finalVersionId }: IssueReport['revisions'][number],
): Promise<void> {
  await transaction.updateMany(
    finalVersions,
    { doc_revised_at: stamp(at) },
    {
      where: and(
        eq(finalVersions.id, finalVersionId),
        isNull(finalVersions.cancelled_at),
        isNull(finalVersions.doc_revised_at),
        isNull(finalVersions.replaced_at),
      ),
    },
  )
}

async function recordArticle(
  transaction: Database,
  issueId: string,
  article: IssueReport['articles'][number],
): Promise<void> {
  let { articleId, copy } = article
  let found = await transaction.findOne(articles, {
    where: and(
      eq(articles.id, articleId),
      eq(articles.issue_id, issueId),
      notNull(articles.created_at),
      isNull(articles.removed_at),
    ),
  })
  if (found === null) return
  if (copy === null) {
    await transaction.delete(printArticles, { article_id: articleId })
    return
  }
  /* A version of another article is not this one's: the copy is kept without it. */
  let version = await transaction.findOne(finalVersions, {
    where: and(
      eq(finalVersions.id, copy.textFinalVersionId),
      eq(finalVersions.article_id, articleId),
    ),
  })
  let stored = await transaction.find(printArticles, { article_id: articleId })
  await transaction.query(printArticles).upsert({
    article_id: articleId,
    folder_id: copy.folderId,
    is_text_changed: copy.isTextChanged,
    issue_id: issueId,
    last_image_number: Math.max(copy.lastImageNumber, stored?.last_image_number ?? 0),
    text_file_id: copy.textFileId,
    text_final_version_id: version?.id ?? null,
  })
  await transaction.deleteMany(printArtworks, { where: { article_id: articleId } })
  let own = await transaction.findMany(artworks, { where: { article_id: articleId } })
  /* One statement for the whole list, so a long one costs one round on the shared connection. */
  await transaction.createMany(
    printArtworks,
    ownCopies(copy.artworks, new Set(own.map((artwork) => artwork.id))).map((artwork) => ({
      article_id: articleId,
      artwork_id: artwork.artworkId,
      copy_file_id: artwork.fileId,
      name: artwork.name,
    })),
  )
}

/** The articles of each issue, in their order. */
async function wantedArticles(
  transaction: Database,
  issueIds: readonly string[],
  artworksOf: Map<string, HolderArtworks>,
): Promise<Map<string, WantedArticle[]>> {
  let texts = await approvedTexts(transaction, issueIds)
  let copies = await copiesOf(transaction, issueIds)
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let result = await transaction.exec(
    sql`SELECT id, issue_id, name, doc_id FROM articles
        WHERE issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND created_at IS NOT NULL AND removed_at IS NULL
        ORDER BY started_at, rowid`,
  )
  let byIssue = new Map<string, WantedArticle[]>()
  for (let row of result.rows ?? []) {
    let article = readRow('articles', row)
    let articleId = article.text('id')
    let wanted: WantedArticle = {
      articleId,
      ...(artworksOf.get(`article:${articleId}`) ?? { artworks: [], withdrawnTags: [] }),
      copy: copies.get(articleId) ?? null,
      docId: article.text('doc_id'),
      folderTag: articleFolderTag(articleId),
      name: article.text('name'),
      text: texts.get(articleId) ?? null,
    }
    let issueId = article.text('issue_id')
    byIssue.set(issueId, [...(byIssue.get(issueId) ?? []), wanted])
  }
  return byIssue
}

/** The artwork groups of each issue, in their order. */
async function wantedGroups(
  transaction: Database,
  issueIds: readonly string[],
  artworksOf: Map<string, HolderArtworks>,
): Promise<Map<string, WantedGroup[]>> {
  let copies = await groupCopiesOf(transaction, issueIds)
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let result = await transaction.exec(
    sql`SELECT id, issue_id, name, note FROM artwork_groups
        WHERE issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND created_at IS NOT NULL AND removed_at IS NULL
        ORDER BY created_at, rowid`,
  )
  let byIssue = new Map<string, WantedGroup[]>()
  for (let row of result.rows ?? []) {
    let group = readRow('artwork_groups', row)
    let groupId = group.text('id')
    let wanted: WantedGroup = {
      ...(artworksOf.get(`group:${groupId}`) ?? { artworks: [], withdrawnTags: [] }),
      copy: copies.get(groupId) ?? null,
      folderTag: groupFolderTag(groupId),
      groupId,
      name: group.text('name'),
      note: group.text('note'),
    }
    let issueId = group.text('issue_id')
    byIssue.set(issueId, [...(byIssue.get(issueId) ?? []), wanted])
  }
  return byIssue
}

export function createPrintHandoffStore(database: Database): PrintHandoffStore {
  return {
    listOpen(at) {
      let hold = stamp(at.subtract({ minutes: SCRIPT_HOLD_MINUTES }))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. An
             issue no run got through has no `filled_at`, and SQLite sorts it first. */
          let open = await transaction.exec(
            sql`SELECT i.id, i.print_folder_id, h.filled_at, h.sheet_id
              FROM issues i LEFT JOIN print_handoffs h ON h.issue_id = i.id
              WHERE i.completed_at IS NOT NULL AND i.closed_at IS NULL
                AND i.removed_at IS NULL AND i.print_folder_id IS NOT NULL
                AND (h.claimed_at IS NULL OR h.claimed_at < ${hold})
              ORDER BY h.filled_at, i.started_at, i.rowid
              LIMIT ${ISSUES_PER_RUN}`,
          )
          let listed = (open.rows ?? []).map((row) => {
            let issue = readRow('issues', row)
            return {
              filledAt: issue.optionalStamp('filled_at'),
              issueId: issue.text('id'),
              printFolderId: issue.text('print_folder_id'),
              sheetId: issue.optionalText('sheet_id'),
            }
          })
          let ids = listed.map((issue) => issue.issueId)
          let artworksOf = await artworksByHolder(transaction, ids)
          let articlesOf = await wantedArticles(transaction, ids, artworksOf)
          let groupsOf = await wantedGroups(transaction, ids, artworksOf)
          return listed.map((issue) => ({
            ...issue,
            articles: articlesOf.get(issue.issueId) ?? [],
            groups: groupsOf.get(issue.issueId) ?? [],
          }))
        }),
      )
    },

    record(
      { articles: articleReports, groups, isComplete, issueId, revisions, sheetId },
      startedAt,
    ) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          for (let article of articleReports) await recordArticle(transaction, issueId, article)
          for (let revision of revisions) await recordRevision(transaction, revision)
          for (let group of groups) await recordGroup(transaction, issueId, group)
          let stored = await transaction.find(printHandoffs, { issue_id: issueId })
          let row = {
            filled_at: isComplete ? stamp(startedAt) : (stored?.filled_at ?? null),
            sheet_id: sheetId ?? stored?.sheet_id ?? null,
          }
          if (stored === null)
            await transaction.create(printHandoffs, { ...row, issue_id: issueId })
          else await transaction.update(printHandoffs, { issue_id: issueId }, row)
        }),
      )
    },

    async summaryOf(issueId) {
      /* In SQL, so that the three counts are of one moment. */
      let result = await database.exec(
        sql`SELECT h.filled_at,
              (SELECT count(*) FROM print_articles p
               WHERE p.issue_id = h.issue_id AND p.text_file_id IS NOT NULL) AS texts,
              (SELECT count(*) FROM print_artworks w
               JOIN print_articles p ON p.article_id = w.article_id
               WHERE p.issue_id = h.issue_id) +
              (SELECT count(*) FROM print_group_artworks w
               JOIN print_groups p ON p.group_id = w.group_id
               WHERE p.issue_id = h.issue_id) AS artworks
            FROM print_handoffs h WHERE h.issue_id = ${issueId}`,
      )
      let [row] = result.rows ?? []
      if (row === undefined) return null
      let summary = readRow('print_handoffs', row)
      let filledAt = summary.optionalStamp('filled_at')
      if (filledAt === null) return null
      return { artworks: summary.integer('artworks'), filledAt, texts: summary.integer('texts') }
    },
  }
}
