import type { Database } from 'remix/data-table'
import { and, eq, inList, isNull, notNull, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  articleFolderTag,
  artworkCopyTag,
  CLAIM_MINUTES,
  groupFolderTag,
  ISSUE_CLAIM_LIMIT,
  type PrintSummary,
  textCopyTag,
} from '../domain/print-handoff.ts'
import { stamp } from '../domain/time.ts'
import { ALL_CLAUSES_APPROVED_F } from './articles.server.ts'
import {
  articles,
  artworkGroups,
  artworks,
  finalVersions,
  printArticles,
  printArtworks,
  printGroupArtworks,
  printGroups,
  printHandoffs,
} from './schema.generated.ts'

/**
 * The print folders of the issues made in the app as `SCRIPT__Publication__Print_Handoff` fills
 * them (cz.vednemesicnik.publikace#110): what each one should hold, what the job last reported it holds, and which run
 * holds an issue now.
 */

/** What an article's folder inside the print folder holds, as the job reported it. */
export type ArticleCopy = {
  artworks: { artworkId: string; fileId: string; name: string }[]
  folderId: string
  isTextChanged: boolean
  lastImageNumber: number
  textFileId: string | null
  textFinalVersionId: string | null
}

/**
 * One article as a claim hands it to the job: what belongs in the folder and what is there. An
 * article whose text lost its approval or whose artworks lost their consent still comes with its
 * copy, and the job bins what is no longer wanted.
 */
export type ClaimedArticle = {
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
  sourceFolderId: string
  /**
   * The newest final version every author agreed to. `revisedAfter` is the moment an edit of the
   * Doc stops being in it, `isStanding` false once a newer version was marked: either way the job
   * keeps the copy it has and says in the _Podklady_ sheet that a new approval is awaited.
   */
  text: {
    copyTag: string
    finalVersionId: string
    isStanding: boolean
    revisedAfter: Temporal.Instant
  } | null
}

/** What an artwork group's folder inside the print folder holds, as the job reported it (cz.vednemesicnik.publikace#133). */
export type GroupCopy = {
  artworks: { artworkId: string; fileId: string; name: string }[]
  folderId: string
  lastImageNumber: number
}

/**
 * One artwork group as a claim hands it to the job (cz.vednemesicnik.publikace#133): its artworks with consent, and its note
 * for the designer, which goes to the _Podklady_ sheet. A group with no artwork with consent and no
 * copy is left out, so an empty group gets no folder.
 */
export type ClaimedGroup = {
  artworks: ClaimedArticle['artworks']
  copy: GroupCopy | null
  folderTag: string
  groupId: string
  name: string
  note: string
  sourceFolderId: string
}

export type ClaimedIssue = {
  articles: ClaimedArticle[]
  groups: ClaimedGroup[]
  issueId: string
  issueName: string
  printFolderId: string
  sheetId: string | null
}

/** What a run did with one issue. An article left out was not reached and stays as it was. */
export type IssueReport = {
  articles: { articleId: string; copy: ArticleCopy | null }[]
  /** Left out by a job written before groups (cz.vednemesicnik.publikace#133), which leaves every group as it was. */
  groups?: { copy: GroupCopy | null; groupId: string }[]
  isComplete: boolean
  issueId: string
  sheetId: string | null
}

export type IssueAnswer = 'accepted' | 'unknown'

export type PrintHandoffStore = {
  /**
   * Opens the run's hold on every open, complete issue with a print folder that no other run
   * holds, and returns what each folder should hold beside what it holds.
   */
  claim(runKey: string, at: Temporal.Instant): Promise<ClaimedIssue[]>
  /**
   * Keeps what the run reported for an issue it holds and releases it; `unknown` for an issue the
   * run does not hold. A complete pass moves the issue's last full run to the run's start.
   */
  record(runKey: string, report: IssueReport): Promise<IssueAnswer>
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
): Promise<Map<string, NonNullable<ClaimedArticle['text']>>> {
  /* In SQL, because the builder has neither `EXISTS` nor `rowid`. */
  let result = await transaction.exec(
    sql`SELECT f.* FROM final_versions f JOIN articles a ON a.id = f.article_id
        WHERE a.issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND f.cancelled_at IS NULL AND ${ALL_CLAUSES_APPROVED_F}
        ORDER BY f.marked_at DESC, f.rowid DESC`,
  )
  let texts = new Map<string, NonNullable<ClaimedArticle['text']>>()
  for (let row of readTableRows(finalVersions, result)) {
    if (texts.has(row.article_id)) continue
    texts.set(row.article_id, {
      copyTag: textCopyTag(row.article_id, row.id),
      finalVersionId: row.id,
      isStanding: row.replaced_at === null,
      revisedAfter: Temporal.Instant.from(row.doc_modified_at ?? row.marked_at),
    })
  }
  return texts
}

/**
 * The artworks of each article and of each artwork group whose conversation is in `Licence`
 * (`01b` _Schváleno_), keyed `article:<id>` and `group:<id>`.
 */
async function consentedArtworks(
  transaction: Database,
  issueIds: readonly string[],
): Promise<Map<string, ClaimedArticle['artworks']>> {
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let result = await transaction.exec(
    sql`SELECT a.* FROM artworks a JOIN artwork_batches b ON b.id = a.batch_id
        WHERE b.issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND b.created_at IS NOT NULL AND b.discarded_at IS NULL AND b.approved_at IS NOT NULL
          AND a.removed_at IS NULL
        ORDER BY b.created_at, b.rowid, a.position, a.rowid`,
  )
  let byHolder = new Map<string, ClaimedArticle['artworks']>()
  for (let row of readTableRows(artworks, result)) {
    let holder = row.group_id === null ? `article:${row.article_id}` : `group:${row.group_id}`
    let list = byHolder.get(holder) ?? []
    list.push({
      artworkId: row.id,
      author: row.author ?? '',
      copyTag: artworkCopyTag(row.id),
      fileId: row.drive_file_id,
      source: row.source ?? '',
      storedName: row.stored_name,
    })
    byHolder.set(holder, list)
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
 * The reported copies of the artworks `ownIds` names, in the list's order: another holder's are
 * left out, and a duplicate keeps its first entry.
 */
function ownCopies(copies: GroupCopy['artworks'], ownIds: ReadonlySet<string>) {
  let first = new Map<string, GroupCopy['artworks'][number]>()
  for (let copy of copies) {
    if (ownIds.has(copy.artworkId) && !first.has(copy.artworkId)) first.set(copy.artworkId, copy)
  }
  return [...first.values()]
}

/** What the job reported of a group of the issue it holds; a group of another issue is ignored. */
async function recordGroup(
  transaction: Database,
  issueId: string,
  group: NonNullable<IssueReport['groups']>[number],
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

/** The articles of each issue that have something to copy or a copy to look after. */
async function claimedArticles(
  transaction: Database,
  issueIds: readonly string[],
  artworksOf: Map<string, ClaimedArticle['artworks']>,
): Promise<Map<string, ClaimedArticle[]>> {
  let texts = await approvedTexts(transaction, issueIds)
  let copies = await copiesOf(transaction, issueIds)
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let result = await transaction.exec(
    sql`SELECT id, issue_id, name, doc_id, folder_id FROM articles
        WHERE issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND created_at IS NOT NULL AND removed_at IS NULL
        ORDER BY started_at, rowid`,
  )
  let byIssue = new Map<string, ClaimedArticle[]>()
  for (let row of result.rows ?? []) {
    let article = readRow('articles', row)
    let articleId = article.text('id')
    let claimed: ClaimedArticle = {
      articleId,
      artworks: artworksOf.get(`article:${articleId}`) ?? [],
      copy: copies.get(articleId) ?? null,
      docId: article.text('doc_id'),
      folderTag: articleFolderTag(articleId),
      name: article.text('name'),
      sourceFolderId: article.text('folder_id'),
      text: texts.get(articleId) ?? null,
    }
    if (claimed.text === null && claimed.artworks.length === 0 && claimed.copy === null) continue
    let issueId = article.text('issue_id')
    byIssue.set(issueId, [...(byIssue.get(issueId) ?? []), claimed])
  }
  return byIssue
}

/** The artwork groups of each issue that have something to copy or a copy to look after. */
async function claimedGroups(
  transaction: Database,
  issueIds: readonly string[],
  artworksOf: Map<string, ClaimedArticle['artworks']>,
): Promise<Map<string, ClaimedGroup[]>> {
  let copies = await groupCopiesOf(transaction, issueIds)
  /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
  let result = await transaction.exec(
    sql`SELECT id, issue_id, name, note, folder_id FROM artwork_groups
        WHERE issue_id IN (SELECT value FROM json_each(${idsJson(issueIds)}))
          AND created_at IS NOT NULL AND removed_at IS NULL
        ORDER BY created_at, rowid`,
  )
  let byIssue = new Map<string, ClaimedGroup[]>()
  for (let row of result.rows ?? []) {
    let group = readRow('artwork_groups', row)
    let groupId = group.text('id')
    let claimed: ClaimedGroup = {
      artworks: artworksOf.get(`group:${groupId}`) ?? [],
      copy: copies.get(groupId) ?? null,
      folderTag: groupFolderTag(groupId),
      groupId,
      name: group.text('name'),
      note: group.text('note'),
      sourceFolderId: group.text('folder_id'),
    }
    if (claimed.artworks.length === 0 && claimed.copy === null) continue
    let issueId = group.text('issue_id')
    byIssue.set(issueId, [...(byIssue.get(issueId) ?? []), claimed])
  }
  return byIssue
}

export function createPrintHandoffStore(database: Database): PrintHandoffStore {
  return {
    claim(runKey, at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
          let open = await transaction.exec(
            sql`SELECT i.id, i.name, i.print_folder_id, h.sheet_id
              FROM issues i LEFT JOIN print_handoffs h ON h.issue_id = i.id
              WHERE i.completed_at IS NOT NULL AND i.closed_at IS NULL
                AND i.removed_at IS NULL AND i.print_folder_id IS NOT NULL
                AND (h.claimed_at IS NULL OR h.claimed_at < ${lease})
              ORDER BY i.started_at, i.rowid
              LIMIT ${ISSUE_CLAIM_LIMIT}`,
          )
          let claimed = (open.rows ?? []).map((row) => {
            let issue = readRow('issues', row)
            return {
              issueId: issue.text('id'),
              issueName: issue.text('name'),
              printFolderId: issue.text('print_folder_id'),
              sheetId: issue.optionalText('sheet_id'),
            }
          })
          let ids = claimed.map((issue) => issue.issueId)
          let handoffs = await transaction.findMany(printHandoffs, {
            where: inList(printHandoffs.issue_id, ids),
          })
          let known = new Set(handoffs.map((handoff) => handoff.issue_id))
          await transaction.createMany(
            printHandoffs,
            ids.filter((id) => !known.has(id)).map((id) => ({ issue_id: id })),
          )
          await transaction.updateMany(
            printHandoffs,
            { claim_key: runKey, claimed_at: stamp(at) },
            { where: inList(printHandoffs.issue_id, ids) },
          )
          let artworksOf = await consentedArtworks(transaction, ids)
          let articlesOf = await claimedArticles(transaction, ids, artworksOf)
          let groupsOf = await claimedGroups(transaction, ids, artworksOf)
          return claimed.map((issue) => ({
            ...issue,
            articles: articlesOf.get(issue.issueId) ?? [],
            groups: groupsOf.get(issue.issueId) ?? [],
          }))
        }),
      )
    },

    record(runKey, report) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let { articles: articleReports, groups = [], isComplete, issueId, sheetId } = report
          let held = await transaction.findOne(printHandoffs, {
            where: { claim_key: runKey, issue_id: issueId },
          })
          if (held === null) return 'unknown'
          for (let article of articleReports) await recordArticle(transaction, issueId, article)
          for (let group of groups) await recordGroup(transaction, issueId, group)
          await transaction.update(
            printHandoffs,
            { issue_id: issueId },
            {
              claim_key: null,
              claimed_at: null,
              filled_at: isComplete ? held.claimed_at : held.filled_at,
              sheet_id: sheetId ?? held.sheet_id,
            },
          )
          return 'accepted'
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
