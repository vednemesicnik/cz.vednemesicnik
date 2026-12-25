import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type { ArticleCommentsStore } from '../data/article-comments.server.ts'
import { type CommentDigestRun, writeCommentDigestRun } from '../domain/article-comments.ts'
import {
  type CommentDigest,
  type CommentedArticle,
  digestsByAuthor,
  type ReadArticle,
  toldArticles,
} from '../domain/comment-digests.ts'
import type { DriveAccessToken } from '../drive/access-token.server.ts'
import type { DocComments } from '../drive/doc-comments.server.ts'
import { commentDigestEmail } from '../mail/comment-digest-email.server.ts'

export type CommentDigestDependencies = {
  comments: ArticleCommentsStore
  docComments(accessToken: string): DocComments
  mailer: Mailer
  now: () => Temporal.Instant
  token(): Promise<DriveAccessToken>
}

/**
 * How many Docs are read at once, each for its comments and its suggestions. A run reads `ARTICLES_PER_RUN` of them
 * at most, which stays under the 300 readings a minute the Docs API gives an account, however fast
 * it answers.
 */
const DOCS_AT_ONCE = 3

/**
 * How many e-mails are on their way at once. The mail service sends one after another, so with more
 * of them the last would run out of its time limit although it went.
 */
const EMAILS_AT_ONCE = 4

/**
 * How long after its start a run begins to read another Doc, and to send another e-mail. With every
 * call then taking its whole time limit, the run still ends within `RUN_LIMIT_MINUTES`.
 */
const READING_LIMIT = Temporal.Duration.from({ minutes: 4 })
const SENDING_LIMIT = Temporal.Duration.from({ minutes: 8 })

type Unread = { article: CommentedArticle; news: null }

/** A failed run that sent nothing and touched no article. */
function failedRun(error: string): JobReport {
  return { error, summary: writeCommentDigestRun({ hasFailed: true, sent: 0, unconfirmed: [] }) }
}

/**
 * One run of the comment digest: reads the Doc of every article of an open issue, sends each author
 * one e-mail with their articles that have something new, and moves the articles whose authors were
 * all told. An article whose Doc could not be read, whose e-mail was not confirmed or that the
 * time did not reach keeps what it had, and the next run tells of it.
 *
 * Nothing is written before everything was sent. A run its process died in can therefore be
 * repeated: it puts the same e-mails together, and the mail service knows their keys.
 */
export function createCommentDigest({
  comments,
  docComments,
  mailer,
  now,
  token,
}: CommentDigestDependencies): (at: Temporal.Instant) => Promise<JobReport> {
  /** Works through the items a batch at a time, and starts no batch past the deadline. */
  async function inBatches<Item, Result>(
    items: readonly Item[],
    { deadline, size }: { deadline: Temporal.Instant; size: number },
    work: (item: Item) => Promise<Result>,
  ): Promise<Result[]> {
    let results: Result[] = []
    while (results.length < items.length && Temporal.Instant.compare(now(), deadline) < 0) {
      let batch = items.slice(results.length, results.length + size)
      results.push(...(await Promise.all(batch.map(work))))
    }
    return results
  }

  return async (at) => {
    let startedAt = now()
    let articles = await comments.listOpen()
    if (articles.length === 0) {
      return {
        error: null,
        summary: writeCommentDigestRun({ hasFailed: false, sent: 0, unconfirmed: [] }),
      }
    }
    let access = await token()
    if (!access.ok) return failedRun(`No access to Drive: ${access.reason}`)

    let docs = docComments(access.accessToken)
    let results = await inBatches(
      articles,
      { deadline: startedAt.add(READING_LIMIT), size: DOCS_AT_ONCE },
      async (article): Promise<ReadArticle | Unread> => ({
        article,
        news: await docs.newsOf(article.docId, article.reportedUntil),
      }),
    )
    let read = results.filter((result): result is ReadArticle => result.news !== null)
    let failed = results.filter((result) => result.news === null)
    for (let { article } of failed) {
      console.error(`[jobs] the comments of article ${article.id} were not read`)
    }

    let digests = digestsByAuthor(read)
    let sent = await inBatches(
      digests,
      { deadline: startedAt.add(SENDING_LIMIT), size: EMAILS_AT_ONCE },
      async (digest) => ({ digest, result: await mailer(commentDigestEmail(digest, at)) }),
    )
    let confirmed = new Set<CommentDigest>()
    let refused = new Set<CommentDigest>()
    for (let { digest, result } of sent) {
      if (result.ok) confirmed.add(digest)
      else if (result.error === 'invalid_recipient') refused.add(digest)
    }
    await comments.record(
      toldArticles(read, digests, { confirmed, refused }).map(({ article, news }) => ({
        articleId: article.id,
        suggestionHashes: news.suggestionHashes,
      })),
      at,
    )

    let unread = articles.length - results.length
    let unsent = digests.length - sent.length
    if (unread + unsent > 0) {
      console.warn(`[jobs] out of time: ${unread} Docs and ${unsent} e-mails wait for the next run`)
    }
    let unconfirmed = sent.filter(({ result }) => !result.ok).map(({ digest }) => digest)
    let run: CommentDigestRun = {
      hasFailed: failed.length > 0,
      sent: confirmed.size,
      unconfirmed: unconfirmed.flatMap(({ articles: told, email }) =>
        told.map(({ article }) => ({ articleName: article.name, email })),
      ),
    }
    let errors = [
      failed.length === 0 ? null : `${failed.length} Docs could not be read`,
      unconfirmed.length === 0 ? null : `${unconfirmed.length} e-mails were not confirmed`,
    ].filter((error) => error !== null)
    return {
      error: errors.length === 0 ? null : errors.join('; '),
      summary: writeCommentDigestRun(run),
    }
  }
}
