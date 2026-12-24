import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { type ArticleStore, createArticleStore } from '../data/articles.server.ts'
import { articleClauses, type ArticleClausesRow, issues } from '../data/schema.generated.ts'
import { type ClauseState, clauseState } from '../domain/approvals.ts'
import { stamp } from '../domain/time.ts'
import { toClauseStatus } from '../data/clause-status.server.ts'
import type { FakeFile } from '../drive/fake-drive.server.ts'
import { runApprovals, seedFinalVersion, sendWaiting } from '../seed-approval-runs.server.ts'
import { createTestApp, seedArticle, seedIssue, type TestApp } from '../test-app.server.ts'

const AT = Temporal.Instant.from('2026-12-23T09:20:00Z')
const MARIE = { displayName: 'Marie Horáková', email: 'marie@vednemesicnik.test' }
const NOTHING = { error: null, summary: null }

let app: TestApp
let article: Awaited<ReturnType<typeof seedArticle>>
let articles: ArticleStore
let clauseKey: string
let issueId: string

function consents(): FakeFile[] {
  return app.drive
    .files()
    .filter((file) => !file.isTrashed && file.parentId === article.licencesFolderId)
}

/** The page the last PDF was made from, which the fake keeps in its temporary Doc. */
function lastPage(): string {
  return app.drive.files().findLast((file) => file.name.startsWith('_tmp_'))?.content ?? ''
}

async function clause(): Promise<ArticleClausesRow> {
  let row = await app.database.findOne(articleClauses, { where: { clause_key: clauseKey } })
  assert.ok(row !== null)
  return row
}

async function stateOf(): Promise<ClauseState> {
  return clauseState(toClauseStatus(await clause()))
}

async function verify(): Promise<void> {
  let { id, reply_message_id } = await clause()
  assert.ok(await articles.verifyClause(id, reply_message_id ?? '', MARIE, AT))
}

describe('reading the replies about final versions', () => {
  beforeEach(async () => {
    app = await createTestApp()
    articles = createArticleStore(app.database)
    issueId = await seedIssue(app, 'VDM_2026_6')
    article = await seedArticle(app, issueId, 'Kavárna v knihovně')
    await seedFinalVersion(app, article, { at: AT.subtract({ hours: 2 }) })
    let [sent] = await sendWaiting(app, { kind: 'sent' }, AT.subtract({ hours: 1 }))
    clauseKey = sent?.clauseKey ?? ''
  })

  afterEach(async () => {
    await app.close()
  })

  it('asks with what finds the author’s thread, as the script asked', async () => {
    assert.deepEqual(await runApprovals(app, { at: AT }), NOTHING)
    assert.deepEqual(app.mailbox.asked, [
      [
        {
          expectedReply: 'Souhlasím',
          key: clauseKey,
          sender: 'tereza.vlkova@external.test',
          subjectContains: ['Kavárna v knihovně'],
          subjectPrefix: 'Žádost o potvrzení finální verze článku',
          subjectTag: clauseKey,
        },
      ],
    ])
    assert.equal(await stateOf(), 'waiting')
  })

  it('files an exact „Souhlasím“ in Licence, and the article is approved', async () => {
    app.mailbox.reply(clauseKey, 'Souhlasím')
    assert.deepEqual(await runApprovals(app, { at: AT }), NOTHING)
    let [pdf] = consents()
    assert.equal(await stateOf(), 'approved')
    assert.equal((await clause()).consent_file_id, pdf?.id)
    assert.match(pdf?.name ?? '', /^Tereza Vlková - redakční doložka [0-9a-f]{64}\.pdf$/)
    let page = lastPage()
    assert.ok(page.includes('Redakční doložka – konverzace'))
    assert.ok(page.includes('Článek: <b>Kavárna v knihovně</b>'))
    assert.ok(!page.includes('ručně posouzena'))
    assert.equal((await articles.findById(article.articleId))?.finalVersion?.clauses.approved, 1)
    await runApprovals(app, { at: AT.add({ minutes: 30 }) })
    assert.equal(app.mailbox.asked.length, 1, 'nothing is asked of an approved clause')
  })

  it('puts another reply in Ke kontrole, and files it once a person takes it for a consent', async () => {
    app.mailbox.reply(clauseKey, 'Souhlasím, jen prosím jiný podpis.')
    await runApprovals(app, { at: AT })
    assert.equal(await stateOf(), 'review')
    assert.equal(await articles.reviewCount(), 1)
    assert.deepEqual(consents(), [])
    await verify()
    await runApprovals(app, { at: AT })
    assert.equal(await stateOf(), 'approved')
    assert.ok(lastPage().includes('Odpověď autora byla ručně posouzena jako souhlas.'))
  })

  it('changes nothing and asks again when the mailbox could not be read', async () => {
    let before = await clause()
    app.mailbox.reply(clauseKey, 'Souhlasím')
    app.mailbox.fail('no answer in time')
    let { error } = await runApprovals(app, { at: AT })
    assert.equal(error, 'Reply check failed: no answer in time')
    assert.deepEqual(await clause(), before)
    app.mailbox.fail(null)
    await runApprovals(app, { at: AT })
    assert.equal(await stateOf(), 'approved')
  })

  it('reads a reply to an e-mail the mail service did not confirm, which went after all', async () => {
    await app.database
      .query(articleClauses)
      .update({ error: 'timeout', sent_at: null, state: 'failed' })
    app.mailbox.reply(clauseKey, 'Souhlasím', { at: AT })
    await runApprovals(app, { at: AT })
    let row = await clause()
    assert.deepEqual([row.state, row.error, row.sent_at], ['sent', null, stamp(AT)])
    assert.equal(await stateOf(), 'approved')
  })

  it('says on the clause that its conversation was not filed, and mends it in the next run', async () => {
    app.mailbox.reply(clauseKey, 'Souhlasím')
    app.drive.failStep('import')
    assert.deepEqual(await runApprovals(app, { at: AT }), NOTHING)
    let version = (await articles.findById(article.articleId))?.finalVersion
    assert.equal(version?.clauses.unarchived, 1)
    assert.equal((await articles.waitingCountsByIssue()).get(issueId), 1)
    app.drive.heal()
    await runApprovals(app, { at: AT })
    assert.equal(await stateOf(), 'approved')
    assert.equal(consents().length, 1)
  })

  it('takes the PDF of a run that died before writing it down', async () => {
    app.mailbox.reply(clauseKey, 'Souhlasím')
    await runApprovals(app, { at: AT })
    let filed = consents().map(({ id }) => id)
    await app.database.query(articleClauses).update({ approved_at: null, consent_file_id: null })
    await runApprovals(app, { at: AT })
    assert.equal(await stateOf(), 'approved')
    assert.deepEqual(
      consents().map(({ id }) => id),
      filed,
    )
  })

  it('bins the PDF of a consent somebody took back while it was filed', async () => {
    app.mailbox.reply(clauseKey, 'ok')
    await runApprovals(app, { at: AT })
    await verify()
    let { id } = await clause()
    let undone: Promise<boolean> | null = null
    app.drive.onCall((call) => {
      if (call.includes('/export')) undone ??= articles.undoClauseVerification(id)
    })
    await runApprovals(app, { at: AT })
    assert.equal(await undone, true)
    assert.equal(await stateOf(), 'review')
    assert.deepEqual(consents(), [])
  })

  it('leaves a clause to the run of the script that took it, and one of a closed issue alone', async () => {
    app.mailbox.reply(clauseKey, 'Souhlasím')
    await app.database
      .query(articleClauses)
      .update({ claimed_at: stamp(AT.subtract({ minutes: 9 })) })
    await runApprovals(app, { at: AT })
    await app.database.update(issues, issueId, { closed_at: stamp(AT) })
    await runApprovals(app, { at: AT.add({ minutes: 30 }) })
    assert.deepEqual(app.mailbox.asked, [])
    await app.database.update(issues, issueId, { closed_at: null })
    await runApprovals(app, { at: AT.add({ minutes: 30 }) })
    assert.equal(await stateOf(), 'approved')
  })

  it('says the trouble with Drive once, though both halves of the run met it', async () => {
    let other = await seedArticle(app, issueId, 'Rozhovor s varhaníkem')
    await seedFinalVersion(app, other, { at: AT })
    app.mailbox.reply(clauseKey, 'Souhlasím')
    let { error } = await runApprovals(app, {
      at: AT,
      token: async () => ({ ok: false, reason: 'unavailable' }),
    })
    assert.equal(error, 'No access to Drive: unavailable')
    assert.equal((await clause()).is_exact_consent, true, 'the reply is written down all the same')
  })
})
