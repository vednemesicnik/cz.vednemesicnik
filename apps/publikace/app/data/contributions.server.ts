import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { Sender } from '../domain/suggestion-rule.ts'
import type { Contribution } from '../domain/suggestions.ts'
import { stamp } from '../domain/time.ts'

type Rows = Record<string, unknown>[]

/** The created articles that were not removed, one row for each author. */
async function readArticleRows(database: Database, after: string): Promise<Rows> {
  let articles = await database.exec(sql`
    SELECT aa.article_id, aa.position, aa.name, aa.email, ar.created_at,
      ar.name AS title, i.name AS issue_name
    FROM article_authors aa
    JOIN articles ar ON ar.id = aa.article_id
    JOIN issues i ON i.id = ar.issue_id
    WHERE ar.created_at > ${after} AND ar.removed_at IS NULL
    ORDER BY ar.rowid, aa.position`)
  return articles.rows ?? []
}

/** The created batches that were not discarded, of an article or a group that was not removed. */
async function readBatchRows(database: Database, after: string): Promise<Rows> {
  let batches = await database.exec(sql`
    SELECT b.id, b.article_id, b.group_id, b.provider_name, b.provider_email, b.created_at,
      COALESCE(ar.name, g.name) AS title, i.name AS issue_name
    FROM artwork_batches b
    JOIN issues i ON i.id = b.issue_id
    LEFT JOIN articles ar ON ar.id = b.article_id
    LEFT JOIN artwork_groups g ON g.id = b.group_id
    WHERE b.created_at > ${after} AND b.discarded_at IS NULL
      AND (ar.id IS NULL OR ar.removed_at IS NULL)
      AND (g.id IS NULL OR g.removed_at IS NULL)
    ORDER BY b.rowid`)
  return batches.rows ?? []
}

/** Who sent what since `since`, for the count alone: `readContributions` without the artworks. */
export async function readSenders(database: Database, since: Temporal.Instant): Promise<Sender[]> {
  let after = stamp(since)
  let articles = await readArticleRows(database, after)
  let batches = await readBatchRows(database, after)
  return [
    ...articles.map((row): Sender => {
      let read = readRow('article_authors', row)
      return { at: read.stamp('created_at'), email: read.text('email'), kind: 'article' }
    }),
    ...batches.map((row): Sender => {
      let read = readRow('artwork_batches', row)
      return { at: read.stamp('created_at'), email: read.text('provider_email'), kind: 'artworks' }
    }),
  ]
}

/**
 * What came to the issues since `since`: a created article for each of its authors, and each
 * artwork batch from its provider. What was removed or discarded meanwhile is not there.
 */
export async function readContributions(
  database: Database,
  since: Temporal.Instant,
): Promise<Contribution[]> {
  let after = stamp(since)
  let articles = await readArticleRows(database, after)
  let batches = await readBatchRows(database, after)
  let artworks = Map.groupBy(
    (
      (
        await database.exec(sql`
          SELECT aw.batch_id, aw.author
          FROM artworks aw
          JOIN artwork_batches b ON b.id = aw.batch_id
          WHERE b.created_at > ${after} AND b.discarded_at IS NULL
          ORDER BY aw.position`)
      ).rows ?? []
    ).map((row) => {
      let read = readRow('artworks', row)
      return { author: read.optionalText('author')?.trim() ?? '', batchId: read.text('batch_id') }
    }),
    ({ batchId }) => batchId,
  )

  return [
    ...articles.map((row): Contribution => {
      let read = readRow('article_authors', row)
      let articleId = read.text('article_id')
      return {
        articleId,
        at: read.stamp('created_at'),
        email: read.text('email'),
        id: `${articleId}-${read.integer('position')}`,
        issueName: read.text('issue_name'),
        kind: 'article',
        name: read.text('name'),
        title: read.text('title'),
      }
    }),
    ...batches.map((row): Contribution => {
      let read = readRow('artwork_batches', row)
      let id = read.text('id')
      let sent = artworks.get(id) ?? []
      return {
        articleId: read.optionalText('article_id'),
        at: read.stamp('created_at'),
        count: sent.length,
        email: read.text('provider_email'),
        groupId: read.optionalText('group_id'),
        id,
        issueName: read.text('issue_name'),
        kind: 'artworks',
        name: read.text('provider_name'),
        signatures: [...new Set(sent.map(({ author }) => author).filter(Boolean))],
        title: read.text('title'),
      }
    }),
  ]
}
