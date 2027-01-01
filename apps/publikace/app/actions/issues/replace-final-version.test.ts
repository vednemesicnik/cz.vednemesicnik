import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createArticleApprovalsStore } from '../../data/article-approvals.server.ts'
import { createArticleStore } from '../../data/articles.server.ts'
import { createProofreadersStore } from '../../data/proofreaders.server.ts'
import { articleAuthors, articleClauses } from '../../data/schema.generated.ts'
import { formatMoment, now, stamp } from '../../domain/time.ts'
import { textOf } from '../../plain-text.ts'
import { replyToClause, sendWaiting } from '../../seed-approval-runs.server.ts'
import {
  connectDriveAccount,
  createTestApp,
  seedAdmin,
  seedArticle,
  seedIssue,
  type TestApp,
  type TestBrowser,
} from '../../test-app.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const LENKA = { email: 'lenka.svobodova@vednemesicnik.test', name: 'Lenka Svobodová' }
const PROOFREADERS = 'korektura@vednemesicnik.test'
const ISSUE = 'VDM_2026_6'
const DETAIL = `/issues/${ISSUE}`
const MARKED_AT = Temporal.Instant.from('2026-11-21T09:12:00Z')

function statusText(html: string): string {
  let toasts = html.matchAll(/<div [^>]*data-toast=""[^>]*>(.*?)<\/div>/gs)
  return [...toasts].map((toast) => textOf(toast[1] ?? '').trim()).join(' | ')
}

function toastAction(html: string): string | null {
  let toast = /<div [^>]*data-toast=""[^>]*>(.*?)<\/div>/s.exec(html)?.[1] ?? ''
  return /action="([^"]*)"/.exec(toast)?.[1]?.replaceAll('&amp;', '&') ?? null
}

/** Where the row's _Označit novou finální verzi…_ leads, from the menu's items. */
function replaceHref(html: string, id: string): string | null {
  let match = new RegExp(
    `"href":"(/issues/${ISSUE}/articles/${id}/final-version/replace\\?marked=[^"]*)"`,
  ).exec(html)
  return match?.[1] ?? null
}

function dialogAction(html: string): string | null {
  return (
    /<form action="([^"]*)"[^>]*data-dialog-actions=""/.exec(html)?.[1]?.replaceAll('&amp;', '&') ??
    null
  )
}

/**
 * An article of two authors whose final version Lenka marked, and whose first clause a run of
 * the job took and sent: the second is still to send, so only one author may have an e-mail.
 */
async function sentToOne(): Promise<{
  app: TestApp
  articleId: string
  docId: string
  editor: TestBrowser
  folderId: string
  proofreader: TestBrowser
}> {
  let app = await createTestApp()
  await seedAdmin(app, MARIE.email)
  await connectDriveAccount(app)
  await createProofreadersStore(app.database).save(PROOFREADERS, MARIE.email, MARKED_AT)
  app.setMembership(PROOFREADERS, (email) =>
    email === LENKA.email
      ? { displayName: null, groupName: null, status: 'member' }
      : { groupName: null, status: 'not-member' },
  )
  let issueId = await seedIssue(app, ISSUE)
  let { articleId, docId, folderId } = await seedArticle(app, issueId, 'Kavárna v knihovně')
  await app.database.create(articleAuthors, {
    article_id: articleId,
    email: 'ondrej.benes@external.test',
    name: 'Ondřej Beneš',
    position: 2,
  })
  let articles = createArticleStore(app.database)
  await articles.takeProofreading(articleId, LENKA, MARKED_AT.subtract({ hours: 1 }), 'writing')
  let marked = await articles.markFinalVersion({
    at: MARKED_AT,
    by: LENKA,
    id: articleId,
    pdf: {
      attemptKey: 'a-1',
      docContentHash: null,
      docModifiedAt: null,
      fileId: 'pdf-old',
      hash: 'h-old',
    },
    takenAt: MARKED_AT.subtract({ hours: 1 }),
  })
  assert.equal(marked.kind, 'done')
  await sendWaiting(app, { kind: 'sent' }, MARKED_AT.add({ minutes: 20 }))
  /* One clause only, as if the run had stopped before the second. */
  await app.database.updateMany(
    articleClauses,
    { first_claimed_at: null, sent_at: null, state: 'pending' },
    { where: { article_id: articleId, position: 2 } },
  )
  let editor = app.browser()
  await editor.signInAs(MARIE.email, MARIE.name)
  let proofreader = app.browser()
  await proofreader.signInAs(LENKA.email, LENKA.name, Date.now() + 60_000, {
    isEditor: false,
    isProofreader: true,
  })
  return { app, articleId, docId, editor, folderId, proofreader }
}

/** Opens the dialog from the row's „⋯“ and confirms it. */
async function replace(editor: TestBrowser, id: string): Promise<Response> {
  let href = replaceHref(await (await editor.get(DETAIL)).text(), id)
  assert.ok(href !== null, 'the row offers the step')
  let dialog = await editor.get(href)
  assert.equal(dialog.status, 200)
  let action = dialogAction(await dialog.text())
  assert.ok(action !== null, 'the dialog posts')
  return editor.post(action, {}, href)
}

describe('a new final version before every author agreed (12r, 12s)', () => {
  it('is offered once a run took a clause, in place of Zrušit finální verzi, and asks first', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      let detail = await (await editor.get(DETAIL)).text()
      assert.ok(detail.includes('"label":"Označit novou finální verzi…"'))
      assert.ok(!detail.includes('/final-version/cancel'), 'the way back has ended')

      let href = replaceHref(detail, articleId)
      assert.ok(href !== null)
      let dialog = textOf(await (await editor.get(href)).text())
      assert.ok(dialog.includes('Označit novou finální verzi?'))
      assert.ok(dialog.includes('Dokument „Kavárna v knihovně“ se uloží jako PDF tak, jak je teď.'))
      assert.ok(
        dialog.includes(
          'Každému autorovi se pošle nové PDF s žádostí o souhlas s redakční doložkou, i tomu, kdo už s dřívější verzí souhlasí.',
        ),
      )
      assert.ok(dialog.includes('Jména v doložkách „Tereza Vlková“ „Ondřej Beneš“'))
      assert.ok(
        dialog.includes(
          `Žádosti k verzi z ${textOf(formatMoment(MARKED_AT, now()))} přestanou platit. Dosavadní souhlasy se do nové verze nezapočítají.`,
        ),
      )
      assert.ok(
        dialog.includes(`Zrušením se obnoví verze z ${textOf(formatMoment(MARKED_AT, now()))}.`),
      )
      assert.ok(dialog.includes('Označit novou verzi'))
    } finally {
      await app.close()
    }
  })

  it('stores a new PDF and new clauses, and nothing more of the old version is sent or asked', async () => {
    let { app, articleId, editor, folderId } = await sentToOne()
    try {
      let answer = await replace(editor, articleId)
      assert.equal(answer.status, 303)
      let after = await (await editor.get(DETAIL)).text()
      assert.equal(statusText(after), 'Nová finální verze je uložená. Vrátit')
      assert.ok(textOf(after).includes('K souhlasu e-mail autorům čeká na odeslání'))
      assert.ok(after.includes('/final-version/cancel'), 'the new version may be cancelled')
      assert.ok(!after.includes('Označit novou finální verzi…'))

      let article = await createArticleStore(app.database).findById(articleId)
      assert.equal(article?.finalVersion?.isReplacement, true)
      assert.equal(article?.finalVersion?.clauses.pending, 2)
      let pdfs = app.drive
        .files()
        .filter((file) => file.parentId === folderId && file.name.endsWith('.pdf'))
      assert.deepEqual(
        pdfs.map((file) => file.id),
        [article?.finalVersion?.pdfFileId],
      )

      /* Both authors are asked, and only the one who may have had the earlier e-mail is told it
         is replaced; the earlier clause still to send never goes. */
      let asked = await createArticleApprovalsStore(app.database).listOpen()
      let clauses = await sendWaiting(app)
      assert.deepEqual(
        clauses.map((clause) => [clause.authorEmail, clause.replacesEarlier]),
        [
          ['tereza.vlkova@external.test', true],
          ['ondrej.benes@external.test', false],
        ],
      )
      assert.deepEqual(asked, [])
    } finally {
      await app.close()
    }
  })

  it('brings the earlier version back as it was with Vrátit, and bins the new PDF', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      await replace(editor, articleId)
      let undo = toastAction(await (await editor.get(DETAIL)).text())
      assert.ok(undo !== null)
      let newPdf = (await createArticleStore(app.database).findById(articleId))?.finalVersion
        ?.pdfFileId
      await editor.post(undo, {}, DETAIL)
      let after = await (await editor.get(DETAIL)).text()
      assert.equal(
        statusText(after),
        `Znovu platí finální verze z ${textOf(formatMoment(MARKED_AT, now()))}.`,
      )

      let article = await createArticleStore(app.database).findById(articleId)
      assert.equal(article?.finalVersion?.at.toString(), MARKED_AT.toString())
      assert.equal(article?.finalVersion?.pdfFileId, 'pdf-old')
      assert.equal(app.drive.files().find((file) => file.id === newPdf)?.isTrashed, true)
      assert.deepEqual(await createArticleStore(app.database).replacedVersions(articleId), [])
      let asked = await createArticleApprovalsStore(app.database).listOpen()
      let clauses = await sendWaiting(app)
      assert.deepEqual(
        clauses.map((clause) => [clause.authorEmail, clause.replacesEarlier]),
        [['ondrej.benes@external.test', false]],
      )
      assert.equal(asked.length, 1)
    } finally {
      await app.close()
    }
  })

  it('answers a row that is no longer true with the version that stands, and writes nothing', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      let href = replaceHref(await (await editor.get(DETAIL)).text(), articleId)
      assert.ok(href !== null)
      let stale = dialogAction(await (await editor.get(href)).text())
      assert.ok(stale !== null)
      await replace(editor, articleId)
      await editor.get(DETAIL)

      /* The page the stale dialog was drawn on: the form keeps its token. */
      let refused = await editor.post(stale, {}, DETAIL)
      assert.equal(refused.status, 303)
      let after = await (await editor.get(DETAIL)).text()
      assert.match(
        statusText(after),
        /^Finální verze už je nahrazená\. Platná verze: .* · Marie Horáková$/,
      )
      assert.equal((await createArticleStore(app.database).replacedVersions(articleId)).length, 1)
    } finally {
      await app.close()
    }
  })

  it('refuses once every author agreed meanwhile', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      let href = replaceHref(await (await editor.get(DETAIL)).text(), articleId)
      assert.ok(href !== null)
      await app.database.updateMany(
        articleClauses,
        {
          approved_at: stamp(MARKED_AT),
          consent_file_id: 'consent-1',
          first_claimed_at: stamp(MARKED_AT),
          sent_at: stamp(MARKED_AT),
          state: 'sent',
        },
        { where: { article_id: articleId } },
      )
      await editor.get(href)
      let after = await (await editor.get(DETAIL)).text()
      assert.equal(
        statusText(after),
        'S touto verzí už souhlasili všichni autoři. Nová finální verze se neuložila.',
      )
      assert.ok(!after.includes('Označit novou finální verzi…'), 'Schváleno is not offered it')
    } finally {
      await app.close()
    }
  })

  it('keeps a Drive that does not answer in the dialog, and the old version stands', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      app.drive.failStep('export')
      let answer = await replace(editor, articleId)
      assert.equal(answer.status, 409)
      let text = textOf(await answer.text())
      assert.ok(text.includes('Zkuste finální verzi za chvíli označit znovu.'))
      assert.ok(text.includes('Označit novou finální verzi?'))
      let article = await createArticleStore(app.database).findById(articleId)
      assert.equal(article?.finalVersion?.pdfFileId, 'pdf-old')
      assert.equal(article?.finalVersion?.isReplacement, false)
    } finally {
      await app.close()
    }
  })

  it('refuses while the Doc has an open suggestion, and the old version stands', async () => {
    let { app, articleId, docId, editor } = await sentToOne()
    try {
      app.drive.docComments.suggest(docId, 'suggest.abc123')
      let answer = await replace(editor, articleId)
      assert.equal(answer.status, 409)
      let page = await answer.text()
      assert.ok(textOf(page).includes('přijme nebo odmítne návrhy úprav.'))
      let article = await createArticleStore(app.database).findById(articleId)
      assert.equal(article?.finalVersion?.pdfFileId, 'pdf-old')

      app.drive.docComments.closeAll(docId)
      let again = dialogAction(page)
      assert.ok(again !== null, 'the dialog still posts')
      assert.equal((await editor.post(again, {}, DETAIL)).status, 303)
      let replaced = await createArticleStore(app.database).findById(articleId)
      assert.equal(replaced?.finalVersion?.isReplacement, true)
    } finally {
      await app.close()
    }
  })

  it('is the editors-in-chief’s: a proofreader is refused and never sees the new version', async () => {
    let { app, articleId, editor, proofreader } = await sentToOne()
    try {
      let href = replaceHref(await (await editor.get(DETAIL)).text(), articleId)
      assert.ok(href !== null)
      assert.equal((await proofreader.get(href)).status, 403)
      await replace(editor, articleId)
      let queue = await (await proofreader.get('/proofreading')).text()
      assert.ok(!queue.includes(`id="article-${articleId}"`), 'the queue leaves it out')
      let marking = (await createArticleStore(app.database).findById(articleId))?.finalVersion
      assert.ok(marking != null)
      let cancelled = await createArticleStore(app.database).cancelFinalVersion(
        articleId,
        Temporal.Now.instant(),
        marking.at,
        LENKA.email,
      )
      assert.deepEqual(cancelled, { kind: 'not-final' })
    } finally {
      await app.close()
    }
  })

  it('takes the old reply out of Ke kontrole, keeps it in the open row, and answers its card', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      let articles = createArticleStore(app.database)
      let at = MARKED_AT.add({ hours: 2 })
      let [held] = await createArticleApprovalsStore(app.database).listOpen()
      assert.ok(held !== undefined)
      let text = 'V druhém odstavci je špatně jméno paní ředitelky.'
      let reply = { at, messageId: 'm-1' }
      await replyToClause(app, held.clauseKey, text, reply)
      assert.equal(await articles.reviewCount(), 1)
      let [card] = await articles.reviewQueue()
      assert.ok(card !== undefined)
      await replace(editor, articleId)
      assert.equal(await articles.reviewCount(), 0)
      /* A run under way across the replacement, which archived it. */
      let archive = { fileId: 'consent-1' }
      assert.equal(
        await replyToClause(app, held.clauseKey, text, { ...reply, archive }),
        'superseded',
      )

      let response = await editor.post(
        `/review/clauses/${card.id}/consent`,
        { reply: 'm-1' },
        '/review',
      )
      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), `/review#reply-clause-${card.id}`)
      let queue = await (await editor.get('/review')).text()
      assert.match(statusText(queue), /^Finální verze už je nahrazená\. Platná verze: /)
      assert.equal((await articles.findById(articleId))?.finalVersion?.clauses.verified, 0)

      let row = textOf(await (await editor.get(`${DETAIL}?article=${articleId}`)).text())
      assert.ok(row.includes(`Nahrazená verze z ${textOf(formatMoment(MARKED_AT, now()))}`), row)
      assert.ok(row.includes(`Označení: ${LENKA.name} · nahrazena`))
      assert.ok(row.includes('Stav doložek při nahrazení verze'))
      assert.ok(row.includes('Jiná odpověď'))
      assert.ok(row.includes('V druhém odstavci je špatně jméno paní ředitelky.'))
      assert.ok(row.includes('Neodesláno'))
    } finally {
      await app.close()
    }
  })

  it('never says of an e-mail a run took that it did not go', async () => {
    let { app, articleId, editor } = await sentToOne()
    try {
      let taken = await createArticleApprovalsStore(app.database).takeToSend(
        MARKED_AT.add({ minutes: 50 }),
      )
      assert.equal(taken.length, 1)
      await replace(editor, articleId)
      let row = textOf(await (await editor.get(`${DETAIL}?article=${articleId}`)).text())
      assert.ok(row.includes('Bez potvrzení odeslání'), row)
      assert.ok(!row.includes('Neodesláno'))
    } finally {
      await app.close()
    }
  })
})
