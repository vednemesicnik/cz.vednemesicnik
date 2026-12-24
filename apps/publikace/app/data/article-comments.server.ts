import type { Database } from 'remix/data-table'
import { inList, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { ARTICLES_PER_RUN } from '../domain/article-comments.ts'
import type { CommentedArticle } from '../domain/comment-digests.ts'
import { stamp } from '../domain/time.ts'
import { articleAuthors } from './schema.generated.ts'

/**
 * How far the authors of each article were told of its Doc (`comment_digests`), for the comment
 * digest of the issues made in the app (cz.vednemesicnik.publikace#170). An article no run told of
 * yet has no row, or an empty one.
 */
export type ArticleCommentsStore = {
  /**
   * The articles of every open, complete issue, those told of longest ago first, at most
   * `ARTICLES_PER_RUN`.
   */
  listOpen(): Promise<CommentedArticle[]>
  /** Moves the articles to `at`, each with every suggestion now told of. */
  record(
    told: readonly { articleId: string; suggestionHashes: readonly string[] }[],
    at: Temporal.Instant,
  ): Promise<void>
}

/** The stored list of hashes; empty for an article no run told of. */
function hashesOf(stored: string | null): string[] {
  let hashes: unknown = stored === null ? [] : JSON.parse(stored)
  if (!Array.isArray(hashes) || !hashes.every((hash) => typeof hash === 'string')) {
    throw new Error('comment_digests.suggestion_hashes: expected a list of texts')
  }
  return hashes
}

export function createArticleCommentsStore(database: Database): ArticleCommentsStore {
  return {
    async listOpen() {
      /* In SQL, because the builder orders by no expression and has no `rowid`. */
      let open = await database.exec(
        sql`SELECT a.id, a.name, a.doc_id, i.name AS issue_name, d.suggestion_hashes,
            coalesce(d.reported_until, a.created_at) AS told_until
          FROM articles a
          JOIN issues i ON i.id = a.issue_id
          LEFT JOIN comment_digests d ON d.article_id = a.id
          WHERE i.completed_at IS NOT NULL AND i.closed_at IS NULL AND i.removed_at IS NULL
            AND a.created_at IS NOT NULL AND a.removed_at IS NULL AND a.doc_id IS NOT NULL
          ORDER BY told_until, a.rowid
          LIMIT ${ARTICLES_PER_RUN}`,
      )
      let rows = (open.rows ?? []).map((row) => readRow('articles', row))
      let authors = await database.findMany(articleAuthors, {
        orderBy: ['position', 'asc'],
        where: inList(
          articleAuthors.article_id,
          rows.map((article) => article.text('id')),
        ),
      })
      let authorsOf = Map.groupBy(authors, (author) => author.article_id)
      return rows.map((article) => ({
        authorEmails: (authorsOf.get(article.text('id')) ?? []).map((author) => author.email),
        docId: article.text('doc_id'),
        id: article.text('id'),
        issueName: article.text('issue_name'),
        name: article.text('name'),
        reportedUntil: article.stamp('told_until'),
        suggestionHashes: hashesOf(article.optionalText('suggestion_hashes')),
      }))
    },

    record(told, at) {
      /* One statement for every article, so a run costs one round on the connection every request
         shares. An article deleted while its Doc was read is left out. */
      return oneAtATime(database, async () => {
        await database.exec(
          sql`INSERT INTO comment_digests (article_id, reported_until, suggestion_hashes)
            SELECT json_extract(told.value, '$.articleId'), ${stamp(at)},
              json(json_extract(told.value, '$.suggestionHashes'))
            FROM json_each(${JSON.stringify(told)}) AS told
            WHERE EXISTS (
              SELECT 1 FROM articles WHERE id = json_extract(told.value, '$.articleId')
            )
            ON CONFLICT (article_id) DO UPDATE SET
              reported_until = excluded.reported_until,
              suggestion_hashes = excluded.suggestion_hashes`,
        )
      })
    },
  }
}
