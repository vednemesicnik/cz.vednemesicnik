import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type {
  Mailer,
  MailMessage,
  MailResult,
} from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { type ArticleStore, createArticleStore } from '../data/articles.server.ts'
import { articleClauses, type ArticleClausesRow, issues } from '../data/schema.generated.ts'
import { stamp } from '../domain/time.ts'
import { approvalMailKey } from '../mail/approval-email.server.ts'
import { approvalsJob, runApprovals, seedFinalVersion } from '../seed-approval-runs.server.ts'
import { createTestApp, seedArticle, seedIssue, type TestApp } from '../test-app.server.ts'

const AT = Temporal.Instant.from('2026-12-23T09:20:00Z')
const MARKED_AT = AT.subtract({ minutes: 5 })
const LENKA = { email: 'lenka.svobodova@vednemesicnik.test', name: 'Lenka Svobodová' }
const TEREZA = { email: 'tereza.vlkova@external.test', name: 'Tereza Vlková' }
const ONDREJ = { email: 'ondrej.benes@external.test', name: 'Ondřej Beneš' }
const NOTHING = { error: null, summary: null }

let app: TestApp
let article: Awaited<ReturnType<typeof seedArticle>>
let articles: ArticleStore
let issueId: string
let pdf: Awaited<ReturnType<typeof seedFinalVersion>>
let clock: Temporal.Instant
let job: ReturnType<typeof approvalsJob>
/** What the mail service delivered. As the real one, it delivers nothing twice under one key. */
let delivered: MailMessage[]
let asked: number
/** What the mail service answers the address in turn, instead of delivering. */
let answers: Map<string, MailResult[]>
/** Called with each message the service was handed, before it answers. */
let onMail: ((message: MailMessage) => Promise<void>) | null

let mailer: Mailer = async (message) => {
  asked += 1
  await onMail?.(message)
  let answer = answers.get(message.to)?.shift()
  if (answer !== undefined && !answer.ok) return answer
  if (!delivered.some((each) => each.idempotencyKey === message.idempotencyKey)) {
    delivered.push(message)
  }
  return { ok: true }
}

function run(at = AT) {
  clock = at
  return job(at)
}

function clauses(): Promise<ArticleClausesRow[]> {
  return app.database.findMany(articleClauses, { orderBy: [['position', 'asc']] })
}

async function states(): Promise<string[]> {
  return (await clauses()).map(({ state }) => state)
}

describe('sending the final versions', () => {
  beforeEach(async () => {
    app = await createTestApp()
    articles = createArticleStore(app.database)
    issueId = await seedIssue(app, 'VDM_2026_6')
    article = await seedArticle(app, issueId, 'Kavárna v knihovně', {
      at: MARKED_AT.subtract({ hours: 2 }),
      authors: [TEREZA, ONDREJ],
    })
    pdf = await seedFinalVersion(app, article, { at: MARKED_AT })
    delivered = []
    asked = 0
    answers = new Map()
    onMail = null
    job = approvalsJob(app, { mailer, now: () => clock })
  })

  afterEach(async () => {
    await app.close()
  })

  it('mails each author the PDF under the key of their clause, and reads the PDF once', async () => {
    let reads = 0
    app.drive.onCall((call) => {
      if (call.includes(pdf.pdfFileId)) reads += 1
    })
    assert.deepEqual(await run(), NOTHING)
    let rows = await clauses()
    assert.deepEqual(
      delivered.map((message) => [message.to, message.idempotencyKey]),
      rows.map((row) => [row.author_email, approvalMailKey(row.clause_key)]),
    )
    assert.deepEqual(delivered[0]?.attachments, [
      {
        data: Buffer.from(`%PDF ${article.articleId}`).toString('base64'),
        filename: `${pdf.hash}.pdf`,
        mimeType: 'application/pdf',
      },
    ])
    assert.equal(reads, 1)
    assert.deepEqual(await states(), ['sent', 'sent'])
    assert.equal(rows[0]?.sent_at, stamp(AT))
    let [first] = app.mailbox.asked
    assert.equal(first?.length, 2, 'the same run asks about the replies')

    await run(AT.add({ minutes: 30 }))
    assert.equal(asked, 2, 'nothing waits any more')
  })

  it('ends Zrušit finální verzi before the first e-mail goes', async () => {
    let cancelled: unknown = null
    onMail = async () => {
      cancelled ??= await articles.cancelFinalVersion(article.articleId, AT, MARKED_AT)
    }
    await run()
    assert.deepEqual(cancelled, { kind: 'too-late' })
  })

  it('sends nothing twice after a run that died before writing anything down', async () => {
    await run()
    /* As the process died with both e-mails gone and the database not told. */
    await app.database.query(articleClauses).update({ sent_at: null, state: 'pending' })
    assert.deepEqual(await run(AT.add({ minutes: 15 })), NOTHING)
    assert.equal(asked, 4)
    assert.deepEqual(
      delivered.map(({ to }) => to),
      [TEREZA.email, ONDREJ.email],
    )
    assert.deepEqual(await states(), ['sent', 'sent'])
  })

  it('leaves a clause to the run of the script that took it, for ten minutes', async () => {
    await app.database.query(articleClauses).update({
      claim_key: 'run-1',
      claimed_at: stamp(AT.subtract({ minutes: 9 })),
      first_claimed_at: stamp(AT.subtract({ minutes: 9 })),
    })
    assert.deepEqual(await run(), NOTHING)
    assert.equal(asked, 0)
    await run(AT.add({ minutes: 2 }))
    assert.deepEqual(await states(), ['sent', 'sent'])
    assert.equal((await clauses())[0]?.claim_key, 'run-1')
  })

  it('sends nothing to who stopped waiting for it while the others were mailed', async () => {
    onMail = async () => {
      await app.database.update(issues, issueId, { closed_at: stamp(AT) })
    }
    assert.deepEqual(await run(), NOTHING)
    assert.deepEqual(
      delivered.map(({ to }) => to),
      [TEREZA.email],
    )
    assert.deepEqual(await states(), ['sent', 'pending'])
  })

  it('writes nothing to a clause whose author was corrected while their e-mail went', async () => {
    onMail = async (message) => {
      if (message.to !== ONDREJ.email) return
      await app.database.updateMany(
        articleClauses,
        { author_email: 'o.benes@external.test', clause_key: 'corrected' },
        { where: { author_email: ONDREJ.email } },
      )
    }
    await run()
    assert.deepEqual(await states(), ['sent', 'pending'])
    await run(AT.add({ minutes: 30 }))
    assert.equal(delivered.at(-1)?.to, 'o.benes@external.test')
  })

  it('tries an unconfirmed e-mail again in the next run, and only then calls it failed', async () => {
    let keys: (string | undefined)[] = []
    onMail = async ({ idempotencyKey, to }) => {
      if (to === TEREZA.email) keys.push(idempotencyKey)
    }
    answers.set(TEREZA.email, [{ error: 'timeout', ok: false }])
    answers.set(ONDREJ.email, [
      { error: 'timeout', ok: false },
      { error: 'server_error', ok: false },
    ])
    assert.deepEqual(await run(), {
      error: '2 e-mail(s) not confirmed, to be tried again: timeout',
      summary: null,
    })
    assert.equal(asked, 2, 'the first try may still be going on')
    assert.deepEqual(await states(), ['pending', 'pending'])

    assert.deepEqual(await run(AT.add({ minutes: 30 })), {
      error: '1 e-mail(s) not sent: server_error',
      summary: null,
    })
    assert.equal(keys.length, 2)
    assert.equal(keys[0], keys[1])
    assert.deepEqual(await states(), ['sent', 'failed'])
    assert.equal((await clauses())[1]?.error, 'server_error')
    /* A copy may have arrived after all, so its reply is asked about; it is sent again by hand. */
    assert.equal(app.mailbox.asked[0]?.length, 2)
    await run(AT.add({ minutes: 60 }))
    assert.equal(asked, 4)
  })

  it('lets an unconfirmed e-mail rest for ten minutes, also when somebody starts a run', async () => {
    answers.set(TEREZA.email, [{ error: 'timeout', ok: false }])
    await run()
    assert.deepEqual(await run(AT.add({ minutes: 2 })), NOTHING)
    assert.equal(asked, 2)
    assert.deepEqual(await states(), ['pending', 'sent'])
    assert.deepEqual(await run(AT.add({ minutes: 10 })), NOTHING)
    assert.deepEqual(await states(), ['sent', 'sent'])
  })

  it('does not repeat what the mail service refused for good', async () => {
    answers.set(TEREZA.email, [{ error: 'invalid_recipient', ok: false }])
    let { error } = await run()
    assert.equal(error, '1 e-mail(s) not sent: invalid_recipient')
    assert.equal(asked, 2)
    assert.deepEqual(await states(), ['failed', 'sent'])
  })

  it('says on every author’s line that the PDF is gone or is another one, and mails nobody', async () => {
    app.drive.seedPdf(pdf.pdfFileId, 'changed.pdf', article.folderId, new Uint8Array([1]))
    let { error } = await run()
    assert.equal(error, '2 e-mail(s) not sent: The PDF on Drive is not the one that was marked.')
    assert.equal(asked, 0)
    assert.deepEqual(await states(), ['failed', 'failed'])
  })

  it('waits with everything when Drive gives no access, or no PDF', async () => {
    let withoutAccess = await runApprovals(app, {
      at: AT,
      mailer,
      token: async () => ({ ok: false, reason: 'disconnected' }),
    })
    assert.equal(withoutAccess.error, 'No access to Drive: disconnected')
    assert.equal((await clauses())[0]?.first_claimed_at, null, 'Zrušit finální verzi still works')

    app.drive.failStep('download')
    let { error } = await run()
    assert.equal(error, 'Drive did not give the PDF of 2 e-mail(s)')
    assert.deepEqual(await states(), ['pending', 'pending'])
    app.drive.heal()
    assert.equal(asked, 0)
    assert.deepEqual(await run(AT.add({ minutes: 30 })), NOTHING)
    assert.deepEqual(await states(), ['sent', 'sent'])
  })

  it('goes on to the next article past one whose PDF it does not get', async () => {
    let other = await seedArticle(app, issueId, 'Rozhovor s varhaníkem', { authors: [TEREZA] })
    await seedFinalVersion(app, other, { at: MARKED_AT.add({ minutes: 1 }) })
    app.drive.seedPdf(pdf.pdfFileId, 'changed.pdf', article.folderId, new Uint8Array([1]))
    await run()
    assert.equal(delivered.length, 1)
    assert.ok(delivered[0]?.subject.includes('Rozhovor s varhaníkem'))
  })

  it('begins no e-mail once its time is up, and sends the rest in the next run', async () => {
    onMail = async () => {
      clock = clock.add({ minutes: 3 })
    }
    assert.deepEqual(await run(), NOTHING)
    assert.deepEqual(await states(), ['sent', 'pending'])
    assert.equal(app.mailbox.asked.length, 1, 'the replies still have their turn')
    onMail = null
    await run(AT.add({ minutes: 30 }))
    assert.deepEqual(await states(), ['sent', 'sent'])
  })

  it('reads the replies even when the sending broke', async () => {
    let { error } = await runApprovals(app, {
      at: AT,
      mailer: async () => {
        throw new TypeError('something this code did not think of')
      },
    })
    assert.equal(error, 'Sending failed: something this code did not think of')
    assert.deepEqual(await states(), ['pending', 'pending'])
  })

  it('sends no more of a version that was replaced meanwhile, and all of the new one next', async () => {
    let bytes = new TextEncoder().encode('%PDF the new one')
    app.drive.seedPdf('pdf-new', 'new.pdf', article.folderId, bytes)
    let hash = createHash('sha256').update(bytes).digest('hex')
    onMail = async () => {
      onMail = null
      let outcome = await articles.replaceFinalVersion({
        at: AT,
        by: LENKA,
        id: article.articleId,
        markedAt: MARKED_AT,
        pdf: {
          attemptKey: 'a-new',
          docContentHash: null,
          docModifiedAt: null,
          fileId: 'pdf-new',
          hash,
        },
      })
      assert.equal(outcome.kind, 'done')
    }
    await run()
    assert.equal(delivered.length, 1)
    await run(AT.add({ minutes: 30 }))
    assert.deepEqual(
      delivered.slice(1).map(({ attachments, to }) => [to, attachments?.[0]?.filename]),
      [
        [TEREZA.email, `${hash}.pdf`],
        [ONDREJ.email, `${hash}.pdf`],
      ],
    )
  })
})
