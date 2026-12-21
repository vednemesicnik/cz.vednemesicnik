import type { Database } from 'remix/data-table'
import { eq, inList, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  ARTICLE_CLAIM_LIMIT,
  CLAIM_MINUTES,
  type UnconfirmedEmail,
} from '../domain/article-comments.ts'
import { stamp } from '../domain/time.ts'
import { articleAuthors, articles, commentDigests } from './schema.generated.ts'

/**
 * The comment digest of the issues made in the app as `SCRIPT__Publication__Article_Comments`
 * runs it (cz.vednemesicnik.publikace#170): which articles it reads, how far each was told of, and which run holds an
 * article now.
 */

/** One article as a claim hands it to the job. */
export type ClaimedCommentArticle = {
  articleId: string
  /** In the order of the article's form. */
  authorEmails: string[]
  docId: string
  issueName: string
  name: string
  /**
   * The moment up to which every author was told of the article's comments and replies: the
   * claim of the last run that confirmed it, or the article's creation before any did.
   */
  reportedUntil: Temporal.Instant
  /** The hashed IDs of the suggestions already told of. */
  suggestionHashes: string[]
}

/** What a run reported of the articles it holds. */
export type CommentDigestReport = {
  /** Read, and every author with something new told of it; their state moves to the claim. */
  articles: { articleId: string; suggestionHashes: readonly string[] }[]
  /** An e-mail to an author the Mailer did not confirm; the article stays as it was. */
  unconfirmed: { articleId: string; email: string }[]
}

export type CommentDigestAnswer = { answer: 'recorded' | 'unknown'; articleId: string }

export type ArticleCommentsStore = {
  /**
   * Opens the run's hold on the articles of every open, complete issue that no other run holds,
   * those told of longest ago first, and returns them.
   */
  claim(runKey: string, at: Temporal.Instant): Promise<ClaimedCommentArticle[]>
  /**
   * Moves each reported article the run holds to the run's claim, and releases every article the
   * run holds, reported or not; `unknown` for one it does not hold. The unconfirmed e-mails of
   * articles it holds come back with each article's name, for the run's summary.
   */
  record(
    runKey: string,
    report: CommentDigestReport,
  ): Promise<{ answers: CommentDigestAnswer[]; unconfirmed: UnconfirmedEmail[] }>
}

/** The stored list of hashes; empty for an article no run ever claimed. */
function hashesOf(stored: string | null): string[] {
  let hashes: unknown = stored === null ? [] : JSON.parse(stored)
  if (!Array.isArray(hashes) || !hashes.every((hash) => typeof hash === 'string')) {
    throw new Error('comment_digests.suggestion_hashes: expected a list of texts')
  }
  return hashes
}

export function createArticleCommentsStore(database: Database): ArticleCommentsStore {
  return {
    claim(runKey, at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* In SQL, because the builder orders by no expression and has no `rowid`. */
          let open = await transaction.exec(
            sql`SELECT a.id, a.name, a.doc_id, i.name AS issue_name, d.suggestion_hashes,
                coalesce(d.reported_until, a.created_at) AS told_until
              FROM articles a
              JOIN issues i ON i.id = a.issue_id
              LEFT JOIN comment_digests d ON d.article_id = a.id
              WHERE i.completed_at IS NOT NULL AND i.closed_at IS NULL AND i.removed_at IS NULL
                AND a.created_at IS NOT NULL AND a.removed_at IS NULL AND a.doc_id IS NOT NULL
                AND (d.claimed_at IS NULL OR d.claimed_at < ${lease})
              ORDER BY told_until, a.rowid
              LIMIT ${ARTICLE_CLAIM_LIMIT}`,
          )
          let claimed = (open.rows ?? []).map((row): ClaimedCommentArticle => {
            let article = readRow('articles', row)
            return {
              articleId: article.text('id'),
              authorEmails: [],
              docId: article.text('doc_id'),
              issueName: article.text('issue_name'),
              name: article.text('name'),
              reportedUntil: article.stamp('told_until'),
              suggestionHashes: hashesOf(article.optionalText('suggestion_hashes')),
            }
          })
          let ids = claimed.map((article) => article.articleId)
          let digests = await transaction.findMany(commentDigests, {
            where: inList(commentDigests.article_id, ids),
          })
          let known = new Set(digests.map((digest) => digest.article_id))
          await transaction.createMany(
            commentDigests,
            ids.filter((id) => !known.has(id)).map((id) => ({ article_id: id })),
          )
          await transaction.updateMany(
            commentDigests,
            { claim_key: runKey, claimed_at: stamp(at) },
            { where: inList(commentDigests.article_id, ids) },
          )
          let authors = await transaction.findMany(articleAuthors, {
            orderBy: ['position', 'asc'],
            where: inList(articleAuthors.article_id, ids),
          })
          let emailsOf = Map.groupBy(authors, (author) => author.article_id)
          return claimed.map((article) => ({
            ...article,
            authorEmails: (emailsOf.get(article.articleId) ?? []).map((author) => author.email),
          }))
        }),
      )
    },

    record(runKey, report) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let held = await transaction
            .query(commentDigests)
            .join(articles, eq(articles.id, commentDigests.article_id))
            .where(eq(commentDigests.claim_key, runKey))
            .select({ articleId: commentDigests.article_id, name: articles.name })
            .all()
          let names = new Map(held.map((article) => [article.articleId, article.name]))

          let recorded = report.articles.filter((article) => names.has(article.articleId))
          /*
           * One statement for every article, so a long report costs one round on the connection
           * every request shares. The claim's own moment is the new mark: the job read the Doc
           * after it, so a comment written in between is told of again rather than never.
           */
          await transaction.exec(
            sql`UPDATE comment_digests
              SET reported_until = claimed_at,
                  suggestion_hashes = json(json_extract(r.value, '$.suggestionHashes'))
              FROM json_each(${JSON.stringify(recorded)}) AS r
              WHERE comment_digests.article_id = json_extract(r.value, '$.articleId')
                AND comment_digests.claim_key = ${runKey}`,
          )
          await transaction.updateMany(
            commentDigests,
            { claim_key: null, claimed_at: null },
            { where: { claim_key: runKey } },
          )
          let answers: CommentDigestAnswer[] = report.articles.map((article) => ({
            answer: names.has(article.articleId) ? 'recorded' : 'unknown',
            articleId: article.articleId,
          }))
          let unconfirmed: UnconfirmedEmail[] = []
          for (let each of report.unconfirmed) {
            let articleName = names.get(each.articleId)
            if (articleName !== undefined) unconfirmed.push({ articleName, email: each.email })
          }
          return { answers, unconfirmed }
        }),
      )
    },
  }
}
