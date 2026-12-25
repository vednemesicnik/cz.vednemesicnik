import { createArticleStore } from './data/articles.server.ts'
import { articleClauses, finalVersions } from './data/schema.generated.ts'
import { stamp } from './domain/time.ts'
import { createDocChanges } from './drive/doc-changes.server.ts'
import { SEEDED_AT, type TestApp } from './test-app.server.ts'

/**
 * Makes an article _Schváleno_ (`01a`): a proofreader marks its final version at `marked` from
 * the Doc as it was at `exported`, and every author agrees in a run two hours later, archived in
 * `Licence`.
 */
export async function seedApproval(
  app: TestApp,
  articleId: string,
  marked = SEEDED_AT.add({ hours: 1 }),
  exported = marked.subtract({ minutes: 5 }),
): Promise<void> {
  /* To the millisecond the database keeps, so the take the mark names is the one stored. */
  let markedAt = marked.round({ roundingMode: 'floor', smallestUnit: 'millisecond' })
  let exportedAt = exported.round({ roundingMode: 'floor', smallestUnit: 'millisecond' })
  let articles = createArticleStore(app.database)
  let proofreader = { email: 'lenka.svobodova@vednemesicnik.test', name: 'Lenka Svobodová' }
  await articles.takeProofreading(
    articleId,
    proofreader,
    markedAt.subtract({ hours: 1 }),
    'writing',
  )
  let outcome = await articles.markFinalVersion({
    at: markedAt,
    by: proofreader,
    id: articleId,
    pdf: {
      attemptKey: `a-${articleId}`,
      docContentHash: null,
      docModifiedAt: exportedAt,
      fileId: `pdf-${articleId}`,
      hash: `h-${articleId}`,
    },
    takenAt: markedAt.subtract({ hours: 1 }),
  })
  if (outcome.kind !== 'done') {
    throw new Error(`The final version was not marked (${outcome.kind}).`)
  }
  await approveClauses(app, articleId, markedAt.add({ hours: 2 }))
}

/** Every author of the article agrees at `approvedAt`, archived in `Licence`. */
export async function approveClauses(
  app: TestApp,
  articleId: string,
  approvedAt: Temporal.Instant,
): Promise<void> {
  let at = stamp(approvedAt)
  let clauses = await app.database.findMany(articleClauses, { where: { article_id: articleId } })
  for (let { id } of clauses) {
    await app.database.update(articleClauses, id, {
      approved_at: at,
      claim_key: `run-${articleId}`,
      consent_file_id: `c-${id}`,
      first_claimed_at: at,
      is_exact_consent: true,
      reply_message_id: `m-${id}`,
      reply_received_at: at,
      reply_text: 'Souhlasím',
      sent_at: at,
      state: 'sent',
    })
  }
}

/**
 * Keeps the Doc's content as it is now with the article's final versions, as marking one does. Without
 * it a seeded version stands for one marked before the content was kept.
 */
export async function keepDocContent(app: TestApp, articleId: string, docId: string) {
  await app.database.updateMany(
    finalVersions,
    { doc_content_hash: await docContentHash(app, docId) },
    { where: { article_id: articleId } },
  )
}

/** What a marking would keep of the Doc as it is now: `null` for one that cannot be compared. */
export async function docContentHash(app: TestApp, docId: string): Promise<string | null> {
  let docs = createDocChanges({ accessToken: 'test-access-token', fetch: app.drive.fetch })
  let content = await docs.contentOf(docId)
  if (content.kind !== 'read') throw new Error('The content of the Doc was not read.')
  return content.hash
}

/**
 * Puts an article's clauses in _Ke kontrole_ (`13a`): its final version marked as `seedApproval`
 * marks it, and every author answering at `at` with `reply`, which is not „Souhlasím“.
 */
export async function seedClauseReply(
  app: TestApp,
  articleId: string,
  at: Temporal.Instant,
  reply = 'Souhlasím, jen opravte prosím jméno fotografa.',
): Promise<void> {
  await seedApproval(app, articleId, at.subtract({ hours: 3 }))
  await app.database.updateMany(
    articleClauses,
    {
      approved_at: null,
      consent_file_id: null,
      is_exact_consent: false,
      reply_received_at: stamp(at.round({ roundingMode: 'floor', smallestUnit: 'millisecond' })),
      reply_text: reply,
    },
    { where: { article_id: articleId } },
  )
}
